package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.PoolDiscoveryService;
import ar.edu.itba.backend.service.PoolService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolDiscoveryIntegrationTest {

    private static final String RIDER_SUB = "discovery-rider-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolDiscoveryService discoveryService;

    @Autowired
    private PoolService poolService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private PoolAuthorization poolAuthorization;

    @Test
    void eligibleRiderCanViewPoolTermsForDiscovery() {
        var scenario = fixture.seedLoneRiderNearPool();
        linkRiderAuth(scenario.riderId());
        entityManager.flush();

        assertTrue(poolAuthorization.canViewPoolTerms(riderAuth(), scenario.poolId(), null));
    }

    @Test
    void eligibleRiderCannotViewTermsWhenPoolClosedForRequests() {
        var scenario = fixture.seedLoneRiderNearPool();
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        pool.setOpenForRequests(false);
        poolDao.merge(pool);
        linkRiderAuth(scenario.riderId());
        entityManager.flush();

        assertFalse(poolAuthorization.canViewPoolTerms(riderAuth(), scenario.poolId(), null));
    }

    @Test
    void discoverReturnsNearbyPoolForEligibleRider() {
        var scenario = fixture.seedLoneRiderNearPool();
        linkRiderAuth(scenario.riderId());
        entityManager.flush();

        var cards = discoveryService.discover(
            riderAuth(),
            PlanningIntegrationFixture.POOL_LAT,
            PlanningIntegrationFixture.POOL_LON,
            null
        );

        assertFalse(cards.isEmpty());
        assertTrue(cards.stream().anyMatch(c -> c.poolId() == scenario.poolId()));
    }

    @Test
    void discoverExcludesPoolWithOpenForRequestsFalse() {
        var scenario = fixture.seedLoneRiderNearPool();
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        pool.setOpenForRequests(false);
        poolDao.merge(pool);
        linkRiderAuth(scenario.riderId());
        entityManager.flush();

        var cards = discoveryService.discover(
            riderAuth(),
            PlanningIntegrationFixture.POOL_LAT,
            PlanningIntegrationFixture.POOL_LON,
            null
        );

        assertTrue(cards.stream().noneMatch(c -> c.poolId() == scenario.poolId()));
    }

    @Test
    void discoverShowsFullPoolWithHasCapacityFalse() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        pool.setOpenForRequests(true);
        pool.setMaxRiders(1);
        poolDao.merge(pool);

        Rider outsider = fixture.addSecondRider(scenario.poolId(), PlanningIntegrationFixture.POOL_LAT, PlanningIntegrationFixture.POOL_LON);
        outsider.setPool(null);
        entityManager.merge(outsider);
        linkRiderAuth(outsider.getId());
        entityManager.flush();

        var cards = discoveryService.discover(
            riderAuth(),
            PlanningIntegrationFixture.POOL_LAT,
            PlanningIntegrationFixture.POOL_LON,
            null
        );

        var card = cards.stream().filter(c -> c.poolId() == scenario.poolId()).findFirst();
        assertTrue(card.isPresent());
        assertFalse(card.get().hasCapacity());
    }

    @Test
    void discoverBlockedAfterFraudRemoval() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        poolService.removeRiderFromPool(scenario.poolId(), scenario.riderId(), ar.edu.itba.backend.model.PoolRemovalReason.FRAUD);
        linkRiderAuth(scenario.riderId());
        entityManager.flush();

        ResponseStatusException ex = assertThrows(
            ResponseStatusException.class,
            () -> discoveryService.discover(
                riderAuth(),
                PlanningIntegrationFixture.POOL_LAT,
                PlanningIntegrationFixture.POOL_LON,
                null
            )
        );
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        entityManager.merge(rider);
    }

    private static UsernamePasswordAuthenticationToken riderAuth() {
        return new UsernamePasswordAuthenticationToken(
            RIDER_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }
}
