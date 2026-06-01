package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.CashSettlementDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PaymentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.util.List;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CashSettlementPendingHttpIntegrationTest {

    private static final String RIDER_SUB = "http-cash-pending-rider-sub";
    private static final String BIZ_SUB = "http-cash-pending-biz-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PaymentService paymentService;

    @Autowired
    private OrderService orderService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void listPendingForPool_returnsPendingSettlements() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = seedRiderWithCash(new BigDecimal("5000.00"));
            linkRiderAuth(seeded.riderId());
            linkBusinessAuth(seeded.businessId(), BIZ_SUB);
            paymentService.requestCashSettlement(
                new CashSettlementDTO(seeded.riderId(), seeded.businessId(), new BigDecimal("3000.00"), null),
                riderAuth()
            );
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{id}/cash-settlements/pending", scenario.poolId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].amount").value(3000.00))
            .andExpect(jsonPath("$[0].status").value("PENDING"));
    }

    @Test
    void listPendingForBusiness_returnsPendingSettlements() throws Exception {
        transactionTemplate.executeWithoutResult(status -> {
            var seeded = seedRiderWithCash(new BigDecimal("5000.00"));
            linkRiderAuth(seeded.riderId());
            linkBusinessAuth(seeded.businessId(), BIZ_SUB);
            paymentService.requestCashSettlement(
                new CashSettlementDTO(seeded.riderId(), seeded.businessId(), new BigDecimal("2500.00"), null),
                riderAuth()
            );
        });

        mockMvc.perform(get("/api/payments/cash-settlements/pending")
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].amount").value(2500.00))
            .andExpect(jsonPath("$[0].status").value("PENDING"));
    }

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

    private void linkBusinessAuth(long businessId, String sub) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.setAuthUserId(sub);
        entityManager.merge(business);
    }

    private static UsernamePasswordAuthenticationToken riderAuth() {
        return new UsernamePasswordAuthenticationToken(RIDER_SUB, null, List.of());
    }
}
