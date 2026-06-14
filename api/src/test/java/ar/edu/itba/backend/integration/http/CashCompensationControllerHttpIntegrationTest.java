package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.CashCompensationCycleJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.CashCompensationService;
import ar.edu.itba.backend.service.OrderService;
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
import java.time.LocalTime;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CashCompensationControllerHttpIntegrationTest {

    private static final String BIZ_SUB = "http-cash-comp-biz-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private PaymentJpaDao paymentJpaDao;

    @Autowired
    private CashCompensationCycleJpaDao cycleJpaDao;

    @Autowired
    private CashCompensationService cashCompensationService;

    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void getConfig_returnsDefaultConfigForPoolAdmin() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/pools/{poolId}/cash-compensation-config", scenario.poolId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pool_id").value(scenario.poolId()));
    }

    @Test
    void getCurrentCycle_returnsNotFoundWhenNoCycleExists() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{poolId}/cash-compensation/current", scenario.poolId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isNotFound());
    }

    @Test
    void listCycles_matrix_andCloseCycle() throws Exception {
        var scenario = transactionTemplate.execute(status -> seedCompensationCycle());
        long cycleId = scenario.cycleId();

        mockMvc.perform(get("/api/pools/{poolId}/cash-compensation/cycles", scenario.poolId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value(cycleId));

        mockMvc.perform(get("/api/pools/{poolId}/cash-compensation/cycles/{cycleId}/matrix",
                scenario.poolId(), cycleId)
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.transfers").isArray());

        mockMvc.perform(post("/api/pools/{poolId}/cash-compensation/cycles/{cycleId}/force-close",
                scenario.poolId(), cycleId)
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("CLOSED_WITH_EXCEPTIONS"));
    }

    @Test
    void patchConfig_andGetCycleById() throws Exception {
        var scenario = transactionTemplate.execute(status -> seedCompensationCycle());

        mockMvc.perform(patch("/api/pools/{poolId}/cash-compensation-config", scenario.poolId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"daily_compensation_grace_hours\": 36}")
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.daily_compensation_grace_hours").value(36));

        mockMvc.perform(get("/api/pools/{poolId}/cash-compensation/cycles/{cycleId}",
                scenario.poolId(), scenario.cycleId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(scenario.cycleId()));
    }

    private record CycleScenario(long poolId, long cycleId) {}

    private CycleScenario seedCompensationCycle() {
        var seeded = fixture.seedSingleRiderPendingOrder();
        Pool pool = poolDao.findById(seeded.poolId()).orElseThrow();
        pool.setDailyCashCompensationEnabled(true);
        pool.setDailyCashCompensationTime(LocalTime.of(23, 0));
        pool.setAdminAuthUserId(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB);
        entityManager.merge(pool);

        if (entityManager.createQuery(
            "SELECT COUNT(p) FROM AdminProfile p WHERE p.authUserId = :sub",
            Long.class
        ).setParameter("sub", PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).getSingleResult() == 0) {
            var adminProfile = new ar.edu.itba.backend.model.AdminProfile();
            adminProfile.setAuthUserId(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB);
            adminProfile.setEmail("cash-comp-admin@test.local");
            adminProfile.setName("Admin");
            adminProfile.setPayoutCbu("0000000000000000000001");
            entityManager.persist(adminProfile);
        } else {
            var existing = entityManager.createQuery(
                "SELECT p FROM AdminProfile p WHERE p.authUserId = :sub",
                ar.edu.itba.backend.model.AdminProfile.class
            ).setParameter("sub", PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).getSingleResult();
            existing.setPayoutCbu("0000000000000000000001");
            entityManager.merge(existing);
        }

        Rider rider = riderDao.findById(seeded.riderId()).orElseThrow();
        Business business = businessDao.findById(seeded.businessId()).orElseThrow();

        Order order = orderDao.findById(seeded.orderId()).orElseThrow();
        order.setPaymentMethod("CASH");
        entityManager.merge(order);
        entityManager.flush();
        orderService.assignRider(seeded.orderId(), seeded.riderId(), null);
        orderService.setStatus(seeded.orderId(), OrderStatus.IN_TRAVEL, null);
        orderService.setStatus(seeded.orderId(), OrderStatus.DELIVERED, null);

        Payment payment = new Payment();
        payment.setRider(rider);
        payment.setBusiness(business);
        payment.setOrder(order);
        payment.setAmount(new BigDecimal("5000"));
        payment.setType(PaymentType.CASH_COLLECTED);
        payment.setStatus(PaymentStatus.CONFIRMED);
        LocalDateTime periodEnd = LocalDateTime.of(2026, 5, 20, 23, 0);
        payment.setCreatedAt(periodEnd.minusHours(2));
        paymentJpaDao.create(payment);
        entityManager.flush();

        var created = cashCompensationService.createCycleForPeriodEnd(pool, periodEnd);
        long cycleId = created.orElseThrow().getId();
        return new CycleScenario(pool.getId(), cycleId);
    }

    private void linkBusinessAuth(long businessId) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.setAuthUserId(BIZ_SUB);
        entityManager.merge(business);
    }
}
