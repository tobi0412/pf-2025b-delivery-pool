package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.service.OrderService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolManualAssignBlockedIntegrationTest {

    private static final String BUSINESS_SUB = "business-pool-it-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private BusinessJpaDao businessJpaDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void businessCannotManuallyAssignInPoolWithAutoAssign() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        linkBusinessAuth(scenario.businessId());
        entityManager.flush();

        var auth = new UsernamePasswordAuthenticationToken(
            BUSINESS_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_BUSINESS"))
        );

        assertThrows(
            ConflictException.class,
            () -> orderService.assignRider(scenario.orderId(), scenario.riderId(), auth)
        );
    }

    @Test
    void riderCannotSelfAssignInPool() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        entityManager.flush();

        var auth = new UsernamePasswordAuthenticationToken(
            "rider-sub",
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );

        assertThrows(
            ConflictException.class,
            () -> orderService.assignRider(scenario.orderId(), scenario.riderId(), auth)
        );
    }

    @Test
    void unauthenticatedAssignStillWorksForInternalFlows() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        org.junit.jupiter.api.Assertions.assertEquals(scenario.riderId(), order.getRider().getId());
    }

    private void linkBusinessAuth(long businessId) {
        Business business = businessJpaDao.findById(businessId).orElseThrow();
        business.setAuthUserId(BUSINESS_SUB);
    }
}
