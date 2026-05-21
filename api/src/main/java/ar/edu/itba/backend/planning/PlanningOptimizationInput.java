package ar.edu.itba.backend.planning;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;

public record PlanningOptimizationInput(
    List<PlanningAgentSnapshot> agents,
    List<PlanningShipmentSnapshot> shipments,
    int maxBatchSize,
    int maxRoutingCalls,
    int maxActiveOrdersPerRider,
    int loadPenaltyMeters,
    int fairnessReservedSlots,
    boolean enforceRoutingBudget,
    Map<Long, List<PlanningActiveLeg>> activePlansByRiderId,
    LocalDateTime optimizationClock,
    PlanningPoliciesSnapshot policiesSnapshot,
    Long poolId,
    PlanningPoolContext poolContext
) {
    public PlanningOptimizationInput {
        Objects.requireNonNull(policiesSnapshot, "policiesSnapshot");
        activePlansByRiderId = activePlansByRiderId == null ? Map.of() : Map.copyOf(activePlansByRiderId);
        optimizationClock = optimizationClock == null ? LocalDateTime.now() : optimizationClock;
    }

    /** Compatibilidad con llamadas sin poolId. */
    public PlanningOptimizationInput(
        List<PlanningAgentSnapshot> agents,
        List<PlanningShipmentSnapshot> shipments,
        int maxBatchSize,
        int maxRoutingCalls,
        int maxActiveOrdersPerRider,
        int loadPenaltyMeters,
        int fairnessReservedSlots,
        boolean enforceRoutingBudget,
        Map<Long, List<PlanningActiveLeg>> activePlansByRiderId,
        LocalDateTime optimizationClock,
        PlanningPoliciesSnapshot policiesSnapshot
    ) {
        this(
            agents,
            shipments,
            maxBatchSize,
            maxRoutingCalls,
            maxActiveOrdersPerRider,
            loadPenaltyMeters,
            fairnessReservedSlots,
            enforceRoutingBudget,
            activePlansByRiderId,
            optimizationClock,
            policiesSnapshot,
            null,
            null
        );
    }
}
