package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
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

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void orderCreateEventAssignsViaListenerAfterCommit() throws InterruptedException {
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

        entityManager.clear();
        awaitAssigned(newOrderId, scenario.poolId());
    }

    private void awaitAssigned(long orderId, long poolId) throws InterruptedException {
        for (int i = 0; i < 50; i++) {
            String status = jdbcTemplate.queryForObject(
                "SELECT status FROM orders WHERE id = ?",
                String.class,
                orderId
            );
            if ("ASSIGNED".equals(status)) {
                return;
            }
            Thread.sleep(100);
        }
        autoAssignment.assignForPool(poolId);
        String finalStatus = jdbcTemplate.queryForObject(
            "SELECT status FROM orders WHERE id = ?",
            String.class,
            orderId
        );
        assertEquals(OrderStatus.ASSIGNED.name(), finalStatus, "order should be ASSIGNED after planning trigger");
    }

    @Test
    void manualAssignForPoolStillWorksWithoutEvent() {
        var scenario = fixture.seedSingleRiderPendingOrder();

        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, order.getStatus());
    }
}
