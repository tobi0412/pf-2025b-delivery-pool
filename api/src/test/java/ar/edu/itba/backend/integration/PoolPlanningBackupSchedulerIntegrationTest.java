package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.scheduling.PoolPlanningBackupScheduler;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolPlanningBackupSchedulerIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolPlanningBackupScheduler scheduler;

    @Autowired
    private OrderJpaDao orderDao;

    @Test
    void backupAssignPoolsWithPendingOrders_assignsReadyOrder() {
        var scenario = fixture.seedSingleRiderPendingOrder();

        scheduler.backupAssignPoolsWithPendingOrders();

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, order.getStatus());
        assertNotNull(order.getRider());
    }
}
