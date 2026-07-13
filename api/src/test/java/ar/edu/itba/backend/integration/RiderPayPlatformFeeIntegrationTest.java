package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.RiderPaySnapshot;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.service.PlatformUsageFeeService;
import ar.edu.itba.backend.service.RiderPayService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@TestPropertySource(properties = {
    "app.platform-fee.monthly-infra-base-per-pool=30000",
    "app.platform-fee.rate-per-order-created=10",
    "app.platform-fee.rate-per-delivery=20",
    "app.platform-fee.rate-per-planning-run=5"
})
@Transactional
class RiderPayPlatformFeeIntegrationTest {

    @Autowired
    private RiderPayService riderPayService;

    @Autowired
    private PlatformUsageFeeService platformUsageFeeService;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private OrderJpaDao orderDao;

    @Test
    void platformFee_computedFromUsageAndSplitEquallyAmongBusinesses() {
        Pool pool = new Pool();
        pool.setName("PlatformFee");
        pool.setCenterLatitude(-34.6);
        pool.setCenterLongitude(-58.38);
        pool.setHourlyRate(BigDecimal.ZERO);
        pool.setCostEqualShareRatio(new BigDecimal("0.5000"));
        pool.setActive(true);
        poolDao.create(pool);

        Business a = biz(pool, "A");
        Business b = biz(pool, "B");

        LocalDateTime periodStart = LocalDateTime.of(2026, 5, 4, 0, 0);
        LocalDateTime periodEnd = LocalDateTime.of(2026, 5, 10, 23, 59, 59);
        LocalDateTime at = periodStart.plusHours(2);

        createDeliveredOrder(a, at);
        createDeliveredOrder(a, at.plusMinutes(5));
        createDeliveredOrder(b, at.plusMinutes(10));

        PlatformUsageFeeService.PlatformUsageFee usage =
            platformUsageFeeService.compute(pool.getId(), periodStart, periodEnd);

        // infra: 30000 × 7/30 = 7000; deliveries: 3 × 20 = 60; orders: 3 × 10 = 30
        assertEquals(new BigDecimal("7090.00"), usage.total());

        RiderPaySnapshot snapshot = riderPayService.compute(pool.getId(), periodStart, periodEnd);

        assertEquals(new BigDecimal("0.00"), snapshot.fleetTotalCost());
        assertEquals(new BigDecimal("7090.00"), snapshot.platformFeePeriod());
        assertEquals(new BigDecimal("7090.00"), snapshot.poolTotalCost());
        assertTrue(snapshot.reconciliationOk());
        assertEquals(3L, snapshot.platformUsage().deliveries());
        assertEquals(3L, snapshot.platformUsage().ordersCreated());

        assertEquals(new BigDecimal("3545.00"), snapshot.businesses().get(0).platformFee());
        assertEquals(new BigDecimal("3545.00"), snapshot.businesses().get(1).platformFee());
    }

    @Test
    void prorateMonthly_usesInclusiveDayCount() {
        BigDecimal fee = PlatformUsageFeeService.prorateMonthly(
            new BigDecimal("30000.00"),
            7,
            30
        );
        assertEquals(new BigDecimal("7000.00"), fee);
    }

    private Business biz(Pool pool, String name) {
        Business business = new Business(name, name.toLowerCase() + "@t.local", "1", "Addr");
        business.setActive(true);
        business.setPool(pool);
        businessDao.create(business);
        return business;
    }

    private void createDeliveredOrder(Business business, LocalDateTime at) {
        Order order = new Order();
        order.setDescription("o");
        order.setDestinationAddress("d");
        order.setStatus(OrderStatus.DELIVERED);
        order.setBusiness(business);
        order.setAmount(BigDecimal.TEN);
        order.setCreationDate(at.minusMinutes(30));
        order.setDeliveredDate(at);
        order.setPaymentMethod("CASH");
        orderDao.create(order);
    }
}
