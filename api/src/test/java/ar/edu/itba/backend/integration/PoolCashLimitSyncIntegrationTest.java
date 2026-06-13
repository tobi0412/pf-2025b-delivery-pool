package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolCreateDTO;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.PoolService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolCashLimitSyncIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolService poolService;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void updatePoolCashLimitDefault_syncsRidersInPool() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        pool.setCashLimitDefault(new BigDecimal("500000"));
        poolDao.merge(pool);

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCashLimit(new BigDecimal("500000"));
        entityManager.merge(rider);
        entityManager.flush();

        poolService.updatePool(
            scenario.poolId(),
            new PoolCreateDTO(null, null, null, new BigDecimal("120000"), null, null, null, null, null, null, null, null)
        );
        entityManager.flush();
        entityManager.clear();

        Rider updated = riderDao.findById(scenario.riderId()).orElseThrow();
        assertEquals(0, new BigDecimal("120000").compareTo(updated.getCashLimit()));
    }
}
