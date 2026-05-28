package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.scheduling.OrderReadyPromotionScheduler;
import ar.edu.itba.backend.service.OrderService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import ar.edu.itba.backend.time.EstimatedReadyTimeUtc;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class OrderReadyPromotionIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderReadyPromotionScheduler readyPromotionScheduler;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void schedulerPromotesPendingWhenEstimatedReadyTimePassed() {
        var scenario = fixture.seedSingleRiderPendingOrder(
            PlanningIntegrationFixture.POOL_LAT + 0.002,
            PlanningIntegrationFixture.POOL_LON + 0.002,
            true
        );
        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setStatus(OrderStatus.PENDING);
        order.setEstimatedReadyTime(EstimatedReadyTimeUtc.nowStored().minusMinutes(1));
        entityManager.flush();

        readyPromotionScheduler.promoteDueOrders();

        order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.READY, order.getStatus());
    }

    @Test
    void markReadyEndpointPromotesPending() {
        var scenario = fixture.seedSingleRiderPendingOrder(
            PlanningIntegrationFixture.POOL_LAT + 0.002,
            PlanningIntegrationFixture.POOL_LON + 0.002,
            true
        );
        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setStatus(OrderStatus.PENDING);
        entityManager.flush();

        orderService.markReady(order.getId(), null);

        order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.READY, order.getStatus());
    }

    @Test
    void pendingWithoutEstimatedTimeStaysUntilManualMark() {
        var scenario = fixture.seedSingleRiderPendingOrder(
            PlanningIntegrationFixture.POOL_LAT + 0.002,
            PlanningIntegrationFixture.POOL_LON + 0.002,
            true
        );
        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setStatus(OrderStatus.PENDING);
        order.setEstimatedReadyTime(null);
        entityManager.flush();

        readyPromotionScheduler.promoteDueOrders();

        order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.PENDING, order.getStatus());

        assertTrue(orderService.promoteToReady(order.getId()));
        assertEquals(OrderStatus.READY, orderDao.findById(order.getId()).orElseThrow().getStatus());
    }
}
