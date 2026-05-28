package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.service.OrderService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
@TestPropertySource(properties = "app.planning.bench-mode=true")
class PoolBenchPurgeIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private PlanningProperties planningProperties;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void purgeRemovesDeliveredAndCancelledInPool() {
        var scenario = transactionTemplate.execute(status -> {
            var s = fixture.seedSingleRiderPendingOrder();
            var order = orderDao.findById(s.orderId()).orElseThrow();
            order.setStatus(OrderStatus.DELIVERED);
            return s;
        });

        int purged = orderService.purgeTerminalOrdersForPool(scenario.poolId());
        assertEquals(1, purged);
        assertTrue(orderDao.findById(scenario.orderId()).isEmpty());
    }

    @Test
    void purgeRequiresBenchMode() {
        planningProperties.setBenchMode(false);
        try {
            var scenario = transactionTemplate.execute(status -> fixture.seedSingleRiderPendingOrder());
            assertThrows(IllegalStateException.class, () ->
                orderService.purgeTerminalOrdersForPool(scenario.poolId())
            );
        } finally {
            planningProperties.setBenchMode(true);
        }
    }
}
