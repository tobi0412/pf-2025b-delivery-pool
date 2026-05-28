package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.PoolRemovalReason;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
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
class PoolRemovalFraudIntegrationTest {

    private static final String RIDER_SUB = "fraud-rider-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolService poolService;

    @Autowired
    private PoolDiscoveryService discoveryService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void fraudRemovalBlocksDiscoveryAndJoin() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        poolService.removeRiderFromPool(scenario.poolId(), scenario.riderId(), PoolRemovalReason.FRAUD);
        linkRiderAuth(scenario.riderId());
        entityManager.flush();

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        assertTrue(rider.getPoolJoinBlocked());
        assertNull(rider.getPool());

        ResponseStatusException ex = assertThrows(
            ResponseStatusException.class,
            () -> discoveryService.discoverForMe(riderAuth(), null)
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
