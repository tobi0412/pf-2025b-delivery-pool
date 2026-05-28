package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.planning.config.PlanningProperties;

import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Merge puntual de overrides sobre {@link PlanningProperties} (whitelist, sin mutar el bean).
 */
public final class PlanningPolicyOverrideApplier {

    private static final Set<String> ALLOWED = Set.of(
        "plannerBatchMax",
        "plannerMaxRoutingCalls",
        "maxActiveOrdersPerRider",
        "loadPenaltyMeters",
        "fairnessReservedSlots",
        "weightWait",
        "weightProximity",
        "weightSize",
        "weightSla",
        "assignReadyWindowMinutesBefore",
        "refillRoutingConfirmRatio",
        "starvationMinutes",
        "starvationBoostLambda",
        "plannerPrefetchExtra",
        "maxOrdersPerBusinessInBatch",
        "assignRequireReadyWindow",
        "assignInsertMaxDetourMeters",
        "assignInsertMaxExtraSeconds",
        "assignInsertMaxPerpendicularMeters",
        "refillMinSecondsBetweenAssignments",
        "refillMaxChain",
        "refillSlaBacklogMinutes",
        "assignedSlaSlackMinutes"
    );

    private PlanningPolicyOverrideApplier() {}

    public record AppliedOverrides(
        int plannerBatchMax,
        int plannerMaxRoutingCalls,
        int maxActiveOrdersPerRider,
        int loadPenaltyMeters,
        int fairnessReservedSlots,
        double weightWait,
        double weightProximity,
        double weightSize,
        double weightSla,
        int assignReadyWindowMinutesBefore,
        double refillRoutingConfirmRatio,
        int starvationMinutes,
        double starvationBoostLambda,
        int plannerPrefetchExtra,
        int maxOrdersPerBusinessInBatch,
        boolean assignRequireReadyWindow,
        int assignInsertMaxDetourMeters,
        int assignInsertMaxExtraSeconds,
        int assignInsertMaxPerpendicularMeters,
        long refillMinSecondsBetweenAssignments,
        int refillMaxChain,
        int refillSlaBacklogMinutes,
        int assignedSlaSlackMinutes,
        int prefetchUrgentSlots,
        int prefetchStarvationSlots,
        int sameBusinessDiscountMeters,
        double nominalSpeedPeakMetersPerSecond,
        double nominalSpeedOffPeakMetersPerSecond,
        int peakTrafficHourStart,
        int peakTrafficHourEnd,
        boolean clusterEnabled,
        double clusterCellDegrees,
        double matrixRoutingDoubtRatio
    ) {
        public PlanningPoliciesSnapshot policiesSnapshot(int shiftEndSlackMinutes) {
            return new PlanningPoliciesSnapshot(
                weightWait,
                weightProximity,
                weightSize,
                weightSla,
                assignReadyWindowMinutesBefore,
                refillRoutingConfirmRatio,
                starvationMinutes,
                starvationBoostLambda,
                plannerPrefetchExtra,
                maxOrdersPerBusinessInBatch,
                assignRequireReadyWindow,
                assignInsertMaxDetourMeters,
                assignInsertMaxExtraSeconds,
                assignInsertMaxPerpendicularMeters,
                refillMinSecondsBetweenAssignments,
                refillMaxChain,
                refillSlaBacklogMinutes,
                assignedSlaSlackMinutes,
                shiftEndSlackMinutes,
                clusterEnabled,
                clusterCellDegrees,
                prefetchUrgentSlots,
                prefetchStarvationSlots,
                sameBusinessDiscountMeters,
                nominalSpeedPeakMetersPerSecond,
                nominalSpeedOffPeakMetersPerSecond,
                peakTrafficHourStart,
                peakTrafficHourEnd,
                0,
                matrixRoutingDoubtRatio
            );
        }
    }

    public static AppliedOverrides apply(PlanningProperties base, Map<String, Object> overrides) {
        if (overrides != null) {
            for (String key : overrides.keySet()) {
                if (!ALLOWED.contains(key)) {
                    throw new IllegalArgumentException("policy override no permitido: " + key);
                }
            }
        }
        return new AppliedOverrides(
            intVal(overrides, "plannerBatchMax", base.getPlannerBatchMax()),
            intVal(overrides, "plannerMaxRoutingCalls", base.getPlannerMaxRoutingCalls()),
            intVal(overrides, "maxActiveOrdersPerRider", base.getMaxActiveOrdersPerRider()),
            intVal(overrides, "loadPenaltyMeters", base.getLoadPenaltyMeters()),
            intVal(overrides, "fairnessReservedSlots", base.getFairnessReservedSlots()),
            doubleVal(overrides, "weightWait", base.getWeightWait()),
            doubleVal(overrides, "weightProximity", base.getWeightProximity()),
            doubleVal(overrides, "weightSize", base.getWeightSize()),
            doubleVal(overrides, "weightSla", base.getWeightSla()),
            intVal(overrides, "assignReadyWindowMinutesBefore", base.getAssignReadyWindowMinutesBefore()),
            doubleVal(overrides, "refillRoutingConfirmRatio", base.getRefillRoutingConfirmRatio()),
            intVal(overrides, "starvationMinutes", base.getStarvationMinutes()),
            doubleVal(overrides, "starvationBoostLambda", base.getStarvationBoostLambda()),
            intVal(overrides, "plannerPrefetchExtra", base.getPlannerPrefetchExtra()),
            intVal(overrides, "maxOrdersPerBusinessInBatch", base.getMaxOrdersPerBusinessInBatch()),
            boolVal(overrides, "assignRequireReadyWindow", base.isAssignRequireReadyWindow()),
            intVal(overrides, "assignInsertMaxDetourMeters", base.getAssignInsertMaxDetourMeters()),
            intVal(overrides, "assignInsertMaxExtraSeconds", base.getAssignInsertMaxExtraSeconds()),
            intVal(overrides, "assignInsertMaxPerpendicularMeters", base.getAssignInsertMaxPerpendicularMeters()),
            longVal(overrides, "refillMinSecondsBetweenAssignments", base.getRefillMinSecondsBetweenAssignments()),
            intVal(overrides, "refillMaxChain", base.getRefillMaxChain()),
            intVal(overrides, "refillSlaBacklogMinutes", base.getRefillSlaBacklogMinutes()),
            intVal(overrides, "assignedSlaSlackMinutes", base.getAssignedSlaSlackMinutes()),
            base.getPrefetchUrgentSlots(),
            base.getPrefetchStarvationSlots(),
            base.getSameBusinessDiscountMeters(),
            base.getNominalSpeedPeakMetersPerSecond(),
            base.getNominalSpeedOffPeakMetersPerSecond(),
            base.getPeakTrafficHourStart(),
            base.getPeakTrafficHourEnd(),
            base.isClusterEnabled(),
            base.getClusterCellDegrees(),
            base.getMatrixRoutingDoubtRatio()
        );
    }

    private static int intVal(Map<String, Object> m, String key, int def) {
        if (m == null || !m.containsKey(key)) {
            return def;
        }
        Object v = m.get(key);
        if (v instanceof Number n) {
            return n.intValue();
        }
        return Integer.parseInt(v.toString());
    }

    private static long longVal(Map<String, Object> m, String key, long def) {
        if (m == null || !m.containsKey(key)) {
            return def;
        }
        Object v = m.get(key);
        if (v instanceof Number n) {
            return n.longValue();
        }
        return Long.parseLong(v.toString());
    }

    private static double doubleVal(Map<String, Object> m, String key, double def) {
        if (m == null || !m.containsKey(key)) {
            return def;
        }
        Object v = m.get(key);
        if (v instanceof Number n) {
            return n.doubleValue();
        }
        return Double.parseDouble(v.toString());
    }

    private static boolean boolVal(Map<String, Object> m, String key, boolean def) {
        if (m == null || !m.containsKey(key)) {
            return def;
        }
        Object v = m.get(key);
        if (v instanceof Boolean b) {
            return b;
        }
        return Boolean.parseBoolean(v.toString());
    }
}
