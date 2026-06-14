package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.LiquidationAccessService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class LiquidationAccessServiceIntegrationTest {

    private static final String BIZ_SUB = "liq-access-biz-sub";
    private static final String RIDER_SUB = "liq-access-rider-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private LiquidationAccessService liquidationAccessService;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void assertPoolAccess_allowsPoolAdmin() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        assertDoesNotThrow(() -> liquidationAccessService.assertPoolAccess(adminAuth(), scenario.poolId()));
    }

    @Test
    void assertPoolAccess_forbiddenForOutsider() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        assertThrows(
            ResponseStatusException.class,
            () -> liquidationAccessService.assertPoolAccess(outsiderAuth(), scenario.poolId())
        );
    }

    @Test
    void resolveMyBusinessIds_returnsOwnedBusinessesInPool() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var business = businessDao.findById(scenario.businessId()).orElseThrow();
        business.setAuthUserId(BIZ_SUB);
        entityManager.merge(business);

        var ids = liquidationAccessService.resolveMyBusinessIds(businessAuth(), scenario.poolId());
        assertEquals(List.of(scenario.businessId()), ids);
    }

    @Test
    void resolveMyRiderId_returnsLinkedRider() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        entityManager.merge(rider);

        long riderId = liquidationAccessService.resolveMyRiderId(riderAuth());
        assertEquals(scenario.riderId(), riderId);
    }

    private static UsernamePasswordAuthenticationToken adminAuth() {
        return new UsernamePasswordAuthenticationToken(
            PlanningIntegrationFixture.DEFAULT_ADMIN_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
    }

    private static UsernamePasswordAuthenticationToken businessAuth() {
        return new UsernamePasswordAuthenticationToken(
            BIZ_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_BUSINESS"))
        );
    }

    private static UsernamePasswordAuthenticationToken riderAuth() {
        return new UsernamePasswordAuthenticationToken(
            RIDER_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }

    private static UsernamePasswordAuthenticationToken outsiderAuth() {
        return new UsernamePasswordAuthenticationToken(
            "outsider-sub",
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }
}
