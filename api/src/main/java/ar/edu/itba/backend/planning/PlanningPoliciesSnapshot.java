package ar.edu.itba.backend.planning;

/**
 * Políticas copiadas desde {@link ar.edu.itba.backend.planning.config.PlanningProperties} para una corrida (§4–§8).
 */
public record PlanningPoliciesSnapshot(
    double weightWait,
    double weightProximity,
    double weightSize,
    /** Urgencia por {@code estimatedReadyTime} (minutos hasta listo / retraso). */
    double weightSla,
    /** Minutos antes de {@code estimatedReadyTime} en que se permite asignar si {@code assignRequireReadyWindow}. */
    int assignReadyWindowMinutesBefore,
    /** Si haversine pasa con Δ &gt; ratio×umbral, confirmar con {@link TravelCostsEstimator} (si no es solo local). */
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
    int shiftEndSlackMinutes,
    boolean clusterEnabled,
    double clusterCellDegrees,
    int prefetchUrgentSlots,
    int prefetchStarvationSlots,
    int sameBusinessDiscountMeters,
    double nominalSpeedPeakMetersPerSecond,
    double nominalSpeedOffPeakMetersPerSecond,
    int peakTrafficHourStart,
    int peakTrafficHourEnd,
    int plannerBatchMaxGeoapify,
    double matrixRoutingDoubtRatio
) {}
