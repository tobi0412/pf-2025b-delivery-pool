package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.PoolService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertNull;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolMembershipIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolService poolService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void removeRiderFromPool_clearsPoolId() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        entityManager.flush();

        poolService.removeRiderFromPool(scenario.poolId(), scenario.riderId());
        entityManager.flush();

        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        assertNull(rider.getPool());
    }
}
