package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolAutoAssignmentIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolAutoAssignmentService autoAssignment;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private PlanningProperties planningProperties;

    @Test
    void assignsPendingOrderToAvailableRiderInPool() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        entityManager.flush();

        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, order.getStatus());
        assertEquals(scenario.riderId(), order.getRider().getId());
        assertNotNull(order.getAssignedDate());
    }

    @Test
    void doesNothingWhenNoPendingOrders() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        entityManager.flush();
        autoAssignment.assignForPool(scenario.poolId());
        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, order.getStatus());
    }

    @Test
    void skipsRiderWithoutGpsCoordinates() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setLatitude(null);
        rider.setLongitude(null);
        rider.setLocationUpdatedAt(null);
        entityManager.flush();

        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.PENDING, order.getStatus());
    }

    @Test
    void respectsMaxActiveOrdersPerRider() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        fixture.addPendingOrder(scenario.businessId(), 2);
        fixture.addPendingOrder(scenario.businessId(), 3);
        entityManager.flush();

        autoAssignment.assignForPool(scenario.poolId());

        long assigned = orderDao.findPendingByPoolId(scenario.poolId(), 100).size();
        long activeForRider = orderDao.countActiveOrdersForRider(scenario.riderId());
        assertTrue(activeForRider <= planningProperties.getMaxActiveOrdersPerRider());
        assertTrue(assigned >= 0);
        assertTrue(activeForRider >= 1);
        assertTrue(activeForRider <= 2);
    }

    @Test
    void poolIdsWithPendingOrdersListsSeededPool() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        entityManager.flush();

        List<Long> poolIds = autoAssignment.poolIdsWithPendingOrders();

        assertTrue(poolIds.contains(scenario.poolId()));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentRunsOnSamePoolDoNotCorruptState() throws Exception {
        var scenario = fixture.seedSingleRiderPendingOrder();
        fixture.addPendingOrder(scenario.businessId(), 2);
        fixture.addPendingOrder(scenario.businessId(), 3);

        int threads = 4;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(threads);
        AtomicInteger errors = new AtomicInteger();

        for (int i = 0; i < threads; i++) {
            pool.submit(() -> {
                try {
                    start.await(5, TimeUnit.SECONDS);
                    autoAssignment.assignForPool(scenario.poolId());
                } catch (Exception ex) {
                    errors.incrementAndGet();
                } finally {
                    done.countDown();
                }
            });
        }
        start.countDown();
        assertTrue(done.await(30, TimeUnit.SECONDS));
        pool.shutdown();

        assertEquals(0, errors.get());
        long active = orderDao.countActiveOrdersForRider(scenario.riderId());
        assertTrue(active <= planningProperties.getMaxActiveOrdersPerRider());
        assertTrue(active >= 1);
    }
}
