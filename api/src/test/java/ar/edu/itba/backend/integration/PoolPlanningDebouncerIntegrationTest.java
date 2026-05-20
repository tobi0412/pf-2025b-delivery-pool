package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.model.Order;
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
import java.time.LocalDateTime;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * El listener + debouncer corren tras commit; este test no usa @Transactional en la clase.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
class PoolPlanningDebouncerIntegrationTest {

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
    void orderCreateEventEventuallyAssignsViaDebouncer() throws Exception {
        var scenario = fixture.seedPoolWithRiderAndBusiness();

        Long newOrderId = transactionTemplate.execute(status -> {
            Order created = orderService.createOrder(
                new OrderCreateDTO(
                    "Nuevo pedido debounce",
                    "Destino debounce",
                    PlanningIntegrationFixture.POOL_LAT + 0.003,
                    PlanningIntegrationFixture.POOL_LON + 0.003,
                    scenario.businessId(),
                    new BigDecimal("2000"),
                    "",
                    "600",
                    java.time.Instant.now().minusSeconds(60),
                    "CARD"
                ),
                null
            );
            return created.getId();
        });

        OrderStatus finalStatus = OrderStatus.PENDING;
        for (int i = 0; i < 60; i++) {
            var created = orderDao.findById(newOrderId).orElseThrow();
            finalStatus = created.getStatus();
            if (finalStatus == OrderStatus.ASSIGNED && created.getRider() != null) {
                return;
            }
            TimeUnit.MILLISECONDS.sleep(100);
        }
        assertEquals(OrderStatus.ASSIGNED, finalStatus, "order should be ASSIGNED after debounced planning");
    }

    @Test
    void manualAssignForPoolStillWorksWithoutEvent() {
        var scenario = fixture.seedSingleRiderPendingOrder();

        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, order.getStatus());
    }
}
