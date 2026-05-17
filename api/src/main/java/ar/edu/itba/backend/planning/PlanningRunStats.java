package ar.edu.itba.backend.planning;

/**
 * Observabilidad de una corrida de planificación (optimizador.md §9).
 */
public record PlanningRunStats(
    String optimizerUsed,
    int batchSize,
    int proposalsBeforeValidation,
    int proposalsAfterValidation,
    boolean externalPlannerCalled,
    boolean fellBackToLocalGreedy,
    int routingCallsUsed,
    double pendingWaitP50Minutes,
    double pendingWaitP95Minutes
) {
    public static PlanningRunStats empty() {
        return new PlanningRunStats("none", 0, 0, 0, false, false, 0, 0, 0);
    }

    public PlanningRunStats withAfterValidation(int after) {
        return new PlanningRunStats(
            optimizerUsed,
            batchSize,
            proposalsBeforeValidation,
            after,
            externalPlannerCalled,
            fellBackToLocalGreedy,
            routingCallsUsed,
            pendingWaitP50Minutes,
            pendingWaitP95Minutes
        );
    }
}
