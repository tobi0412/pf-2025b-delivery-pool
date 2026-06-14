package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PaymentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PaymentControllerHttpIntegrationTest {

    private static final String RIDER_SUB = "http-payment-rider-sub";
    private static final String BIZ_SUB = "http-payment-biz-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PaymentService paymentService;

    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private PaymentJpaDao paymentJpaDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void listPayments_withoutRiderId_returnsEmptyList() throws Exception {
        mockMvc.perform(get("/api/payments"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void listPayments_withRiderId_returnsRiderPayments() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedSingleRiderPendingOrder();
            recordCashCollected(seeded.orderId(), seeded.riderId(), seeded.businessId());
            return seeded;
        });

        mockMvc.perform(get("/api/payments").param("riderId", String.valueOf(scenario.riderId())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].rider_id").value(scenario.riderId()))
            .andExpect(jsonPath("$[0].type").value("CASH_COLLECTED"))
            .andExpect(jsonPath("$[0].status").value("CONFIRMED"));
    }

    @Test
    void cashSettlement_createsPendingSettlement() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = seedRiderWithCash(new BigDecimal("4000.00"));
            linkRiderAuth(seeded.riderId());
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        mockMvc.perform(post("/api/payments/cash-settlement")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "rider_id": %d,
                      "business_id": %d,
                      "amount": 2000.00
                    }
                    """.formatted(scenario.riderId(), scenario.businessId()))
                .with(user(RIDER_SUB).roles("RIDER")))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.amount").value(2000.00))
            .andExpect(jsonPath("$.status").value("PENDING"));
    }

    @Test
    void confirmCashSettlement_byBusiness() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = seedRiderWithCash(new BigDecimal("4000.00"));
            linkRiderAuth(seeded.riderId());
            linkBusinessAuth(seeded.businessId());
            var settlement = paymentService.requestCashSettlement(
                new ar.edu.itba.backend.dto.CashSettlementDTO(
                    seeded.riderId(), seeded.businessId(), new BigDecimal("1500.00"), null),
                new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                    RIDER_SUB, null, java.util.List.of())
            );
            return new SettlementScenario(seeded.poolId(), settlement.id());
        });

        mockMvc.perform(post("/api/payments/cash-settlements/{id}/confirm", scenario.settlementId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("CONFIRMED"));
    }

    @Test
    void recordCashCollected_forDeliveredCashOrder() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = seedRiderWithCash(new BigDecimal("1000.00"));
            return seeded.orderId();
        });

        mockMvc.perform(post("/api/payments/cash-collected")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"order_id\": %d}".formatted(scenario)))
            .andExpect(status().isNoContent());
    }

    private record SettlementScenario(long poolId, long settlementId) {}

    private PlanningIntegrationFixture.Scenario seedRiderWithCash(BigDecimal cashAmount) {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setPaymentMethod("CASH");
        entityManager.merge(order);
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        orderService.setStatus(scenario.orderId(), OrderStatus.IN_TRAVEL, null);
        orderService.setStatus(scenario.orderId(), OrderStatus.DELIVERED, null);
        entityManager.flush();

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCurrentCashAmount(cashAmount);
        entityManager.merge(rider);
        entityManager.flush();
        return scenario;
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        entityManager.merge(rider);
    }

    private void linkBusinessAuth(long businessId) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.setAuthUserId(BIZ_SUB);
        entityManager.merge(business);
    }

    private void recordCashCollected(long orderId, long riderId, long businessId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        Business business = businessDao.findById(businessId).orElseThrow();

        Order order = orderDao.findById(orderId).orElseThrow();
        order.setPaymentMethod("CASH");
        entityManager.merge(order);

        orderService.assignRider(order.getId(), riderId, null);
        orderService.setStatus(order.getId(), OrderStatus.IN_TRAVEL, null);
        orderService.setStatus(order.getId(), OrderStatus.DELIVERED, null);

        Payment payment = new Payment();
        payment.setRider(rider);
        payment.setBusiness(business);
        payment.setOrder(order);
        payment.setAmount(new BigDecimal("1500"));
        payment.setType(PaymentType.CASH_COLLECTED);
        payment.setStatus(PaymentStatus.CONFIRMED);
        payment.setCreatedAt(LocalDateTime.now());
        paymentJpaDao.create(payment);
    }
}
