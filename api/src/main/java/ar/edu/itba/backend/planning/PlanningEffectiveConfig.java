package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.planning.config.PlanningProperties;

/**
 * Valores efectivos de planificación para una sola corrida (base + overrides puntuales).
 */
public record PlanningEffectiveConfig(
    int plannerBatchMax,
    int plannerBatchMaxGeoapify,
    int plannerMaxRoutingCalls,
    int maxActiveOrdersPerRider,
    int loadPenaltyMeters,
    int fairnessReservedSlots,
    int plannerPrefetchExtra,
    int plannerPrefetchBurstMax,
    String planningOptimizerProvider,
    PlanningPoliciesSnapshot policiesSnapshot
) {
    public static PlanningEffectiveConfig from(PlanningProperties props, int shiftEndSlackMinutes) {
        return from(props, shiftEndSlackMinutes, java.util.Map.of());
    }

    public static PlanningEffectiveConfig from(
        PlanningProperties props,
        int shiftEndSlackMinutes,
        java.util.Map<String, Object> overrides
    ) {
        var applied = PlanningPolicyOverrideApplier.apply(props, overrides);
        return new PlanningEffectiveConfig(
            applied.plannerBatchMax(),
            props.getPlannerBatchMaxGeoapify(),
            applied.plannerMaxRoutingCalls(),
            applied.maxActiveOrdersPerRider(),
            applied.loadPenaltyMeters(),
            applied.fairnessReservedSlots(),
            props.getPlannerPrefetchExtra(),
            props.getPlannerPrefetchBurstMax(),
            props.getPlanningOptimizerProvider(),
            applied.policiesSnapshot(shiftEndSlackMinutes)
        );
    }

    public int effectiveBatchMax(String optimizerOverride) {
        String provider = optimizerOverride;
        if (provider == null || provider.isBlank()) {
            provider = planningOptimizerProvider;
        }
        if (provider != null && provider.equalsIgnoreCase("geoapify")) {
            return Math.min(plannerBatchMax, plannerBatchMaxGeoapify);
        }
        return plannerBatchMax;
    }

    public int resolveReadyFetchLimit(long readyCount) {
        int base = plannerBatchMax + fairnessReservedSlots + plannerPrefetchExtra;
        if (readyCount <= base) {
            return base;
        }
        long extra = Math.min(readyCount - base, plannerPrefetchBurstMax);
        return (int) Math.min(readyCount, base + extra);
    }
}
