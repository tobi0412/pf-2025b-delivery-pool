package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PoolMetricsIntegrationTest {

    private static final String BIZ_SUB = "metrics-biz-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void metrics_returnsOperationalCountsForBusiness() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            Business business = businessDao.findById(seeded.businessId()).orElseThrow();
            business.setAuthUserId(BIZ_SUB);

            Rider rider = riderDao.findById(seeded.riderId()).orElseThrow();
            LocalDateTime now = LocalDateTime.now();

            createDeliveredOrder(business, rider, now.minusHours(2), now.minusMinutes(20));
            createDeliveredOrder(business, rider, now.minusHours(4), now.minusMinutes(35));
            createDeliveredOrder(business, rider, now.minusHours(6), now.minusMinutes(50));
            createCancelledOrder(business, now.minusHours(1));

            return seeded;
        });

        mockMvc.perform(get("/api/pools/{poolId}/metrics", scenario.poolId())
                .param("business_id", String.valueOf(scenario.businessId()))
                .param("period", "7d")
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.business.delivered_count").value(3))
            .andExpect(jsonPath("$.business.cancelled_count").value(1))
            .andExpect(jsonPath("$.business.success_rate").value(0.75))
            .andExpect(jsonPath("$.business.orders_by_day").isArray())
            .andExpect(jsonPath("$.pool.shift_reserved_count").isNumber());
    }

    @Test
    void metrics_summaryPart_returnsBusinessWithoutPool() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            Business business = businessDao.findById(seeded.businessId()).orElseThrow();
            business.setAuthUserId(BIZ_SUB);
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{poolId}/metrics", scenario.poolId())
                .param("business_id", String.valueOf(scenario.businessId()))
                .param("period", "7d")
                .param("part", "summary")
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.business.delivered_count").isNumber())
            .andExpect(jsonPath("$.pool").doesNotExist());
    }

    @Test
    void businessMetrics_summaryPart_returnsOperationalWithoutPool() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            Business business = businessDao.findById(seeded.businessId()).orElseThrow();
            business.setAuthUserId(BIZ_SUB);
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{poolId}/metrics/business", scenario.poolId())
                .param("business_id", String.valueOf(scenario.businessId()))
                .param("period", "7d")
                .param("part", "summary")
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.operational.delivered_count").isNumber())
            .andExpect(jsonPath("$.operational.cancelled_before_assignment_count").isNumber())
            .andExpect(jsonPath("$.financial").doesNotExist())
            .andExpect(jsonPath("$.pool").doesNotExist());
    }

    @Test
    void businessMetrics_financialPart_returnsFinancialBlock() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            Business business = businessDao.findById(seeded.businessId()).orElseThrow();
            business.setAuthUserId(BIZ_SUB);
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{poolId}/metrics/business", scenario.poolId())
                .param("business_id", String.valueOf(scenario.businessId()))
                .param("period", "7d")
                .param("part", "financial")
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.financial.business_id").value(scenario.businessId()))
            .andExpect(jsonPath("$.operational").doesNotExist());
    }

    @Test
    void metrics_poolPart_returnsPoolWithoutBusiness() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            Business business = businessDao.findById(seeded.businessId()).orElseThrow();
            business.setAuthUserId(BIZ_SUB);
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{poolId}/metrics", scenario.poolId())
                .param("business_id", String.valueOf(scenario.businessId()))
                .param("period", "7d")
                .param("part", "pool")
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.business").doesNotExist())
            .andExpect(jsonPath("$.pool.shift_reserved_count").isNumber());
    }

    private void createDeliveredOrder(Business business, Rider rider, LocalDateTime created, LocalDateTime delivered) {
        Order order = new Order();
        order.setDescription("Metric test");
        order.setDestinationAddress("Dest");
        order.setDestinationLatitude(-34.60);
        order.setDestinationLongitude(-58.38);
        order.setStatus(OrderStatus.DELIVERED);
        order.setBusiness(business);
        order.setRider(rider);
        order.setAmount(new BigDecimal("1500"));
        order.setCreationDate(created);
        order.setAssignedDate(created.plusMinutes(5));
        order.setPickedUpDate(created.plusMinutes(12));
        order.setDeliveredDate(delivered);
        order.setNotes("");
        order.setClientPhone("1");
        order.setPaymentMethod("CASH");
        orderDao.create(order);
    }

    private void createCancelledOrder(Business business, LocalDateTime cancelled) {
        Order order = new Order();
        order.setDescription("Cancelled");
        order.setDestinationAddress("Dest");
        order.setStatus(OrderStatus.CANCELLED);
        order.setBusiness(business);
        order.setAmount(new BigDecimal("1000"));
        order.setCreationDate(cancelled.minusMinutes(30));
        order.setCancelledDate(cancelled);
        order.setNotes("");
        order.setClientPhone("1");
        order.setPaymentMethod("CASH");
        orderDao.create(order);
    }
}
