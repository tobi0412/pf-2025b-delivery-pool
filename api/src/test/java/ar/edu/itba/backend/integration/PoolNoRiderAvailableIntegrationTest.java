package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * REQ 3.3 del informe: sin repartidor disponible el pedido listo no se asigna.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolNoRiderAvailableIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolAutoAssignmentService autoAssignment;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void req33_noRidersInPool_readyOrderRemainsUnassigned() {
        var scenario = fixture.seedPoolWithReadyOrderNoRiders();
        entityManager.flush();

        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.READY, order.getStatus());
        assertNull(order.getRider());
        assertNull(order.getAssignedDate());
    }

    @Test
    void req33_allRidersUnavailable_readyOrderRemainsUnassigned() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        var rider = entityManager.find(
            ar.edu.itba.backend.model.Rider.class,
            scenario.riderId()
        );
        rider.setAvailable(false);
        entityManager.flush();

        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.READY, order.getStatus());
        assertNull(order.getRider());
    }
}
