package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.PoolPlanningDiagnosticsService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
class PoolPlanningDiagnosticsIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolPlanningDiagnosticsService diagnosticsService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void diagnoseReportsUnavailableRiderWhenNotAvailable() {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedSingleRiderPendingOrder();
            Rider rider = riderDao.findById(seeded.riderId()).orElseThrow();
            rider.setAvailable(false);
            entityManager.merge(rider);
            return seeded;
        });

        var dto = diagnosticsService.diagnose(scenario.poolId());

        assertTrue(dto.readyOrders() >= 1);
        assertEquals(1, dto.ridersInPool());
        assertEquals(0, dto.ridersAvailable());
        assertFalse(dto.canAssign());
        assertTrue(dto.hints().stream().anyMatch(h -> h.contains("Disponible")));
    }
}
