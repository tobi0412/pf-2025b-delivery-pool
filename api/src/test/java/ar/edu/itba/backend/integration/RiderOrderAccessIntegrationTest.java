package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.AuthService;
import ar.edu.itba.backend.service.OrderService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

@SpringBootTest
@ActiveProfiles("test")
class RiderOrderAccessIntegrationTest {

    private static final String LINKED_SUB = "linked-rider-sub-no-role";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private OrderService orderService;

    @Autowired
    private AuthService authService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void linkedRiderSeesAssignedOrdersEvenWithoutRoleRider() {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedSingleRiderPendingOrder();
            linkRiderAuth(seeded.riderId());
            orderService.assignRider(seeded.orderId(), seeded.riderId(), null);
            return seeded;
        });

        var auth = new UsernamePasswordAuthenticationToken(
            LINKED_SUB,
            "n/a",
            List.of(new SimpleGrantedAuthority("ROLE_BUSINESS"))
        );
        var filter = authService.buildOrderAccessFilter(auth);
        var orders = orderService.getOrders(OrderStatus.ASSIGNED, null, null, filter);

        assertFalse(orders.isEmpty());
        assertEquals(scenario.orderId(), orders.get(0).getId());
        assertEquals(scenario.riderId(), orders.get(0).getRider().getId());
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(LINKED_SUB);
        entityManager.merge(rider);
    }
}
