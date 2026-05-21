package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

/**
 * El listener corre tras commit; este test no usa @Transactional en la clase.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
class PoolPlanningTriggerIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private PoolAutoAssignmentService autoAssignment;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void orderCreateEventAssignsViaListenerAfterCommit() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();

        Long newOrderId = transactionTemplate.execute(status -> {
            var created = orderService.createOrder(
                new OrderCreateDTO(
                    "Nuevo pedido planning",
                    "Destino planning",
                    PlanningIntegrationFixture.POOL_LAT + 0.003,
                    PlanningIntegrationFixture.POOL_LON + 0.003,
                    scenario.businessId(),
                    new BigDecimal("2000"),
                    "",
                    "600",
                    Instant.now().minusSeconds(60),
                    "CARD"
                ),
                null
            );
            return created.getId();
        });

        var order = orderDao.findById(newOrderId).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, order.getStatus(), "order should be ASSIGNED after planning trigger");
        assertNotNull(order.getRider());
    }

    @Test
    void manualAssignForPoolStillWorksWithoutEvent() {
        var scenario = fixture.seedSingleRiderPendingOrder();

        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, order.getStatus());
    }
}
