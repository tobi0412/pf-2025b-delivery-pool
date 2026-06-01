package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.persistence.PlanningRunSnapshotJpaDao;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

class PlanningMetricsServiceTest {

    private final PlanningRunSnapshotJpaDao snapshotDao = mock(PlanningRunSnapshotJpaDao.class);
    private final PlanningMetricsService service = new PlanningMetricsService(snapshotDao);

    @Test
    void recordsAndRetrievesLastRunPerPool() {
        var report = new PlanningRunReport(
            42L,
            LocalDateTime.of(2026, 5, 15, 14, 0),
            "local-matching",
            10L,
            78,
            8,
            5,
            4,
            3,
            1,
            0,
            false,
            false,
            12,
            8.5,
            15.2,
            "-3460:-5838",
            Map.of("cash_limit", 2),
            Map.of("refill_gate", 1)
        );

        service.recordRun(report);

        var loaded = service.getLastRun(42L).orElseThrow();
        assertEquals("local-matching", loaded.optimizerUsed());
        assertEquals(1, loaded.assignPersisted());
        assertEquals(2, loaded.assignFailureReasons().get("cash_limit"));
    }

    @Test
    void tracksMatrixInfeasibleReasonsPerRun() {
        service.beginMatrixTracking();
        service.recordMatrixInfeasible("geofence_pickup");
        service.recordMatrixInfeasible("geofence_pickup");
        service.recordMatrixInfeasible("cash_limit");

        Map<String, Integer> drained = service.drainMatrixReasons();
        assertEquals(2, drained.get("geofence_pickup"));
        assertEquals(1, drained.get("cash_limit"));
        assertTrue(service.drainMatrixReasons().isEmpty());
    }

    @Test
    void enrichWithWaitStatsComputesPercentiles() {
        var shipments = List.of(
            PlanningTestFixtures.shipmentNear(1, 1, -34.6, -58.38, 60),
            PlanningTestFixtures.shipmentNear(2, 1, -34.6, -58.38, 10)
        );
        var base = new PlanningRunStats("local", 2, 2, 2, false, false, 0, 0, 0);
        var enriched = service.enrichWithWaitStats(shipments, PlanningTestFixtures.BASE_TIME, base);
        assertTrue(enriched.pendingWaitP50Minutes() >= 10);
        assertTrue(enriched.pendingWaitP95Minutes() >= enriched.pendingWaitP50Minutes());
    }

    @Test
    void toDtoMapsAllFields() {
        var dto = service.toDto(new PlanningRunReport(
            1L, PlanningTestFixtures.BASE_TIME, "geoapify", 5, 10, 5, 3, 2, 2, 0, 0,
            true, true, 4, 1.0, 2.0, "cell", Map.of(), Map.of()
        ));
        assertEquals(1L, dto.poolId());
        assertTrue(dto.externalPlannerCalled());
        assertTrue(dto.fellBackToLocalGreedy());
    }
}
