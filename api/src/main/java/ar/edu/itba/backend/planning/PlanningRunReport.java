package ar.edu.itba.backend.planning;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * Snapshot de la última corrida de planificación por pool (observabilidad §13).
 */
public record PlanningRunReport(
    long poolId,
    LocalDateTime completedAt,
    String optimizerUsed,
    long readyTotalInPool,
    int prefetchLimit,
    int pendingFetched,
    int batchSize,
    int proposalsBeforeValidation,
    int proposalsAfterValidation,
    int assignPersisted,
    int assignFailed,
    boolean externalPlannerCalled,
    boolean fellBackToLocalGreedy,
    int routingCallsUsed,
    double pendingWaitP50Minutes,
    double pendingWaitP95Minutes,
    String primaryClusterCell,
    Map<String, Integer> assignFailureReasons,
    Map<String, Integer> matrixInfeasibleReasons
) {
    public static PlanningRunReport empty(long poolId) {
        return new PlanningRunReport(
            poolId,
            LocalDateTime.now(),
            "none",
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            false,
            false,
            0,
            0,
            0,
            null,
            Map.of(),
            Map.of()
        );
    }
}
