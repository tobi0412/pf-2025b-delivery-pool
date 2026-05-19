package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.service.OrderReassignService;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@TestPropertySource(properties = "app.planning.assigned-stale-minutes=20")
@Transactional
class OrderReassignIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderReassignService orderReassignService;

    @Autowired
    private PoolAutoAssignmentService autoAssignment;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void staleAssignedOrderReturnsToPendingAndCanBeReassigned() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setAssignedDate(LocalDateTime.now().minusMinutes(25));
        entityManager.flush();

        int reassigned = orderReassignService.reassignAllStaleAssigned();
        assertEquals(1, reassigned);

        order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.PENDING, order.getStatus());
        assertNull(order.getRider());
        assertNull(order.getAssignedDate());

        autoAssignment.assignForPool(scenario.poolId());

        order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, order.getStatus());
        assertNotNull(order.getRider());
    }

    @Test
    void inTravelOrderIsNotReassignedByStaleJob() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        orderService.setStatus(scenario.orderId(), OrderStatus.IN_TRAVEL, null);
        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setAssignedDate(LocalDateTime.now().minusMinutes(25));
        entityManager.flush();

        int reassigned = orderReassignService.reassignAllStaleAssigned();
        assertEquals(0, reassigned);

        order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.IN_TRAVEL, order.getStatus());
        assertEquals(scenario.riderId(), order.getRider().getId());
    }

    @Test
    void adminCanForceReassignAssignedOrder() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        entityManager.flush();

        var adminAuth = new UsernamePasswordAuthenticationToken(
            "admin-sub",
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
        orderReassignService.reassignOrder(scenario.orderId(), adminAuth);

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.PENDING, order.getStatus());
        assertNull(order.getRider());
    }
}
