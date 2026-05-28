package ar.edu.itba.backend.planning.config;

import ar.edu.itba.backend.planning.PlanningPoliciesSnapshot;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.planning")
public class PlanningProperties {

    private boolean autoAssignEnabled = true;
    private long autoAssignBackupIntervalMs = 60_000;

    private int plannerBatchMax = 25;
    private int plannerMaxRoutingCalls = 200;
    private int maxActiveOrdersPerRider = 2;
    private int loadPenaltyMeters = 2000;

    /** {@code WEIGHT_WAIT} — edad en minutos (negativa en score compuesto vía ranker). */
    private double weightWait = 1.0;

    /** {@code WEIGHT_PROX} — metros haversine a rider más cercano. */
    private double weightProximity = 0.001;

    /** {@code WEIGHT_SIZE} — fracción del monto normalizado. */
    private double weightSize = 0.0001;

    /** {@code WEIGHT_SLA} — minutos hasta/vencidos de {@code estimatedReadyTime}. */
    private double weightSla = 2.0;

    /** Ventana: no asignar hasta X min antes de {@code estimatedReadyTime} (si assignRequireReadyWindow). */
    private int assignReadyWindowMinutesBefore = 5;

    /** Refill: confirmar con routing si Δ_haversine &gt; ratio × umbral (0 = desactivado). */
    private double refillRoutingConfirmRatio = 0.85;

    private int starvationMinutes = 45;
    private double starvationBoostLambda = 0.5;

    private int fairnessReservedSlots = 3;

    /** Candidatos extra traídos antes de rankear el batch (§5). */
    private int plannerPrefetchExtra = 50;

    /**
     * Si la cola READY supera el prefetch base, se suma hasta este tope extra por corrida
     * (evita que pedidos fuera del ventana inicial nunca entren al ranker).
     */
    private int plannerPrefetchBurstMax = 100;

    /** 0 = sin tope de diversidad por comercio en el batch (§4.3 round-robin opcional). */
    private int maxOrdersPerBusinessInBatch = 8;

    private String planningTravelCostProvider = "local";
    private String planningOptimizerProvider = "local";

    /** {@code PLANNING_ROUTE_GEOMETRY_PROVIDER}: {@code geoapify} | {@code none} */
    private String planningRouteGeometryProvider = "geoapify";

    /** GPS del rider: máxima antigüedad aceptada para entrar al greedy / refill dinámico. */
    private long riderLocationMaxStaleSeconds = 600;

    /** Si true y falta {@code location_updated_at}, se aceptan lat/lon legacy hasta primer PATCH GPS. */
    private boolean trustLegacyRiderCoordinatesWithoutTimestamp = true;

    private boolean assignRequireReadyWindow = false;

    private int assignInsertMaxDetourMeters = 600;
    private int assignInsertMaxExtraSeconds = 180;
    private int assignInsertMaxPerpendicularMeters = 300;

    private long refillMinSecondsBetweenAssignments = 45;
    private int refillMaxChain = 2;
    private int refillSlaBacklogMinutes = 25;
    private int assignedSlaSlackMinutes = 15;

    /** §8 POOL_STRICT — si true, no se mezclan riders/pedidos fuera del mismo pool (ya garantizado por corrida). */
    private boolean poolStrict = true;

    /** Spec 001: si false, ni ROLE_ADMIN puede asignar manual en pools con auto-assign. */
    private boolean poolAllowAdminManualAssign = true;

    /** Spec 007: minutos en ASSIGNED sin IN_TRAVEL antes de volver a PENDING. */
    private int assignedStaleMinutes = 20;

    private boolean clusterEnabled = true;
    private double clusterCellDegrees = 0.01;
    private int prefetchUrgentSlots = 8;
    private int prefetchStarvationSlots = 5;
    private int sameBusinessDiscountMeters = 1500;
    private double nominalSpeedPeakMetersPerSecond = 6.0;
    private double nominalSpeedOffPeakMetersPerSecond = 9.0;
    private int peakTrafficHourStart = 11;
    private int peakTrafficHourEnd = 15;
    private int plannerBatchMaxGeoapify = 18;
    private double matrixRoutingDoubtRatio = 0.85;

    /** Trace estructurado y overrides por corrida (optimizer-bench / demo). */
    private boolean benchMode = false;

    public PlanningPoliciesSnapshot toPoliciesSnapshot(int shiftEndSlackMinutes) {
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
            plannerBatchMaxGeoapify,
            matrixRoutingDoubtRatio
        );
    }

    public boolean isAutoAssignEnabled() {
        return autoAssignEnabled;
    }

    public void setAutoAssignEnabled(boolean autoAssignEnabled) {
        this.autoAssignEnabled = autoAssignEnabled;
    }

    public long getAutoAssignBackupIntervalMs() {
        return autoAssignBackupIntervalMs;
    }

    public void setAutoAssignBackupIntervalMs(long autoAssignBackupIntervalMs) {
        this.autoAssignBackupIntervalMs = autoAssignBackupIntervalMs;
    }

    public int getPlannerBatchMax() {
        return plannerBatchMax;
    }

    public void setPlannerBatchMax(int plannerBatchMax) {
        this.plannerBatchMax = plannerBatchMax;
    }

    public int getPlannerMaxRoutingCalls() {
        return plannerMaxRoutingCalls;
    }

    public void setPlannerMaxRoutingCalls(int plannerMaxRoutingCalls) {
        this.plannerMaxRoutingCalls = plannerMaxRoutingCalls;
    }

    public int getMaxActiveOrdersPerRider() {
        return maxActiveOrdersPerRider;
    }

    public void setMaxActiveOrdersPerRider(int maxActiveOrdersPerRider) {
        this.maxActiveOrdersPerRider = maxActiveOrdersPerRider;
    }

    public int getLoadPenaltyMeters() {
        return loadPenaltyMeters;
    }

    public void setLoadPenaltyMeters(int loadPenaltyMeters) {
        this.loadPenaltyMeters = loadPenaltyMeters;
    }

    public double getWeightWait() {
        return weightWait;
    }

    public void setWeightWait(double weightWait) {
        this.weightWait = weightWait;
    }

    public double getWeightProximity() {
        return weightProximity;
    }

    public void setWeightProximity(double weightProximity) {
        this.weightProximity = weightProximity;
    }

    public double getWeightSize() {
        return weightSize;
    }

    public void setWeightSize(double weightSize) {
        this.weightSize = weightSize;
    }

    public double getWeightSla() {
        return weightSla;
    }

    public void setWeightSla(double weightSla) {
        this.weightSla = weightSla;
    }

    public int getAssignReadyWindowMinutesBefore() {
        return assignReadyWindowMinutesBefore;
    }

    public void setAssignReadyWindowMinutesBefore(int assignReadyWindowMinutesBefore) {
        this.assignReadyWindowMinutesBefore = assignReadyWindowMinutesBefore;
    }

    public double getRefillRoutingConfirmRatio() {
        return refillRoutingConfirmRatio;
    }

    public void setRefillRoutingConfirmRatio(double refillRoutingConfirmRatio) {
        this.refillRoutingConfirmRatio = refillRoutingConfirmRatio;
    }

    public int getStarvationMinutes() {
        return starvationMinutes;
    }

    public void setStarvationMinutes(int starvationMinutes) {
        this.starvationMinutes = starvationMinutes;
    }

    public double getStarvationBoostLambda() {
        return starvationBoostLambda;
    }

    public void setStarvationBoostLambda(double starvationBoostLambda) {
        this.starvationBoostLambda = starvationBoostLambda;
    }

    public int getFairnessReservedSlots() {
        return fairnessReservedSlots;
    }

    public void setFairnessReservedSlots(int fairnessReservedSlots) {
        this.fairnessReservedSlots = fairnessReservedSlots;
    }

    public int getPlannerPrefetchExtra() {
        return plannerPrefetchExtra;
    }

    public void setPlannerPrefetchExtra(int plannerPrefetchExtra) {
        this.plannerPrefetchExtra = plannerPrefetchExtra;
    }

    public int getPlannerPrefetchBurstMax() {
        return plannerPrefetchBurstMax;
    }

    public void setPlannerPrefetchBurstMax(int plannerPrefetchBurstMax) {
        this.plannerPrefetchBurstMax = plannerPrefetchBurstMax;
    }

    public int getMaxOrdersPerBusinessInBatch() {
        return maxOrdersPerBusinessInBatch;
    }

    public void setMaxOrdersPerBusinessInBatch(int maxOrdersPerBusinessInBatch) {
        this.maxOrdersPerBusinessInBatch = maxOrdersPerBusinessInBatch;
    }

    public String getPlanningTravelCostProvider() {
        return planningTravelCostProvider;
    }

    public void setPlanningTravelCostProvider(String planningTravelCostProvider) {
        this.planningTravelCostProvider = planningTravelCostProvider;
    }

    public String getPlanningOptimizerProvider() {
        return planningOptimizerProvider;
    }

    public void setPlanningOptimizerProvider(String planningOptimizerProvider) {
        this.planningOptimizerProvider = planningOptimizerProvider;
    }

    public String getPlanningRouteGeometryProvider() {
        return planningRouteGeometryProvider;
    }

    public void setPlanningRouteGeometryProvider(String planningRouteGeometryProvider) {
        this.planningRouteGeometryProvider = planningRouteGeometryProvider;
    }

    public long getRiderLocationMaxStaleSeconds() {
        return riderLocationMaxStaleSeconds;
    }

    public void setRiderLocationMaxStaleSeconds(long riderLocationMaxStaleSeconds) {
        this.riderLocationMaxStaleSeconds = riderLocationMaxStaleSeconds;
    }

    public boolean isTrustLegacyRiderCoordinatesWithoutTimestamp() {
        return trustLegacyRiderCoordinatesWithoutTimestamp;
    }

    public void setTrustLegacyRiderCoordinatesWithoutTimestamp(boolean trustLegacyRiderCoordinatesWithoutTimestamp) {
        this.trustLegacyRiderCoordinatesWithoutTimestamp = trustLegacyRiderCoordinatesWithoutTimestamp;
    }

    public boolean isAssignRequireReadyWindow() {
        return assignRequireReadyWindow;
    }

    public void setAssignRequireReadyWindow(boolean assignRequireReadyWindow) {
        this.assignRequireReadyWindow = assignRequireReadyWindow;
    }

    public int getAssignInsertMaxDetourMeters() {
        return assignInsertMaxDetourMeters;
    }

    public void setAssignInsertMaxDetourMeters(int assignInsertMaxDetourMeters) {
        this.assignInsertMaxDetourMeters = assignInsertMaxDetourMeters;
    }

    public int getAssignInsertMaxExtraSeconds() {
        return assignInsertMaxExtraSeconds;
    }

    public void setAssignInsertMaxExtraSeconds(int assignInsertMaxExtraSeconds) {
        this.assignInsertMaxExtraSeconds = assignInsertMaxExtraSeconds;
    }

    public int getAssignInsertMaxPerpendicularMeters() {
        return assignInsertMaxPerpendicularMeters;
    }

    public void setAssignInsertMaxPerpendicularMeters(int assignInsertMaxPerpendicularMeters) {
        this.assignInsertMaxPerpendicularMeters = assignInsertMaxPerpendicularMeters;
    }

    public long getRefillMinSecondsBetweenAssignments() {
        return refillMinSecondsBetweenAssignments;
    }

    public void setRefillMinSecondsBetweenAssignments(long refillMinSecondsBetweenAssignments) {
        this.refillMinSecondsBetweenAssignments = refillMinSecondsBetweenAssignments;
    }

    public int getRefillMaxChain() {
        return refillMaxChain;
    }

    public void setRefillMaxChain(int refillMaxChain) {
        this.refillMaxChain = refillMaxChain;
    }

    public int getRefillSlaBacklogMinutes() {
        return refillSlaBacklogMinutes;
    }

    public void setRefillSlaBacklogMinutes(int refillSlaBacklogMinutes) {
        this.refillSlaBacklogMinutes = refillSlaBacklogMinutes;
    }

    public int getAssignedSlaSlackMinutes() {
        return assignedSlaSlackMinutes;
    }

    public void setAssignedSlaSlackMinutes(int assignedSlaSlackMinutes) {
        this.assignedSlaSlackMinutes = assignedSlaSlackMinutes;
    }

    public boolean isClusterEnabled() {
        return clusterEnabled;
    }

    public void setClusterEnabled(boolean clusterEnabled) {
        this.clusterEnabled = clusterEnabled;
    }

    public double getClusterCellDegrees() {
        return clusterCellDegrees;
    }

    public void setClusterCellDegrees(double clusterCellDegrees) {
        this.clusterCellDegrees = clusterCellDegrees;
    }

    public int getPrefetchUrgentSlots() {
        return prefetchUrgentSlots;
    }

    public void setPrefetchUrgentSlots(int prefetchUrgentSlots) {
        this.prefetchUrgentSlots = prefetchUrgentSlots;
    }

    public int getPrefetchStarvationSlots() {
        return prefetchStarvationSlots;
    }

    public void setPrefetchStarvationSlots(int prefetchStarvationSlots) {
        this.prefetchStarvationSlots = prefetchStarvationSlots;
    }

    public int getSameBusinessDiscountMeters() {
        return sameBusinessDiscountMeters;
    }

    public void setSameBusinessDiscountMeters(int sameBusinessDiscountMeters) {
        this.sameBusinessDiscountMeters = sameBusinessDiscountMeters;
    }

    public double getNominalSpeedPeakMetersPerSecond() {
        return nominalSpeedPeakMetersPerSecond;
    }

    public void setNominalSpeedPeakMetersPerSecond(double nominalSpeedPeakMetersPerSecond) {
        this.nominalSpeedPeakMetersPerSecond = nominalSpeedPeakMetersPerSecond;
    }

    public double getNominalSpeedOffPeakMetersPerSecond() {
        return nominalSpeedOffPeakMetersPerSecond;
    }

    public void setNominalSpeedOffPeakMetersPerSecond(double nominalSpeedOffPeakMetersPerSecond) {
        this.nominalSpeedOffPeakMetersPerSecond = nominalSpeedOffPeakMetersPerSecond;
    }

    public int getPeakTrafficHourStart() {
        return peakTrafficHourStart;
    }

    public void setPeakTrafficHourStart(int peakTrafficHourStart) {
        this.peakTrafficHourStart = peakTrafficHourStart;
    }

    public int getPeakTrafficHourEnd() {
        return peakTrafficHourEnd;
    }

    public void setPeakTrafficHourEnd(int peakTrafficHourEnd) {
        this.peakTrafficHourEnd = peakTrafficHourEnd;
    }

    public int getPlannerBatchMaxGeoapify() {
        return plannerBatchMaxGeoapify;
    }

    public void setPlannerBatchMaxGeoapify(int plannerBatchMaxGeoapify) {
        this.plannerBatchMaxGeoapify = plannerBatchMaxGeoapify;
    }

    public double getMatrixRoutingDoubtRatio() {
        return matrixRoutingDoubtRatio;
    }

    public void setMatrixRoutingDoubtRatio(double matrixRoutingDoubtRatio) {
        this.matrixRoutingDoubtRatio = matrixRoutingDoubtRatio;
    }

    public boolean isPoolStrict() {
        return poolStrict;
    }

    public void setPoolStrict(boolean poolStrict) {
        this.poolStrict = poolStrict;
    }

    public boolean isPoolAllowAdminManualAssign() {
        return poolAllowAdminManualAssign;
    }

    public void setPoolAllowAdminManualAssign(boolean poolAllowAdminManualAssign) {
        this.poolAllowAdminManualAssign = poolAllowAdminManualAssign;
    }

    public int getAssignedStaleMinutes() {
        return assignedStaleMinutes;
    }

    public void setAssignedStaleMinutes(int assignedStaleMinutes) {
        this.assignedStaleMinutes = assignedStaleMinutes;
    }

    public boolean isBenchMode() {
        return benchMode;
    }

    public void setBenchMode(boolean benchMode) {
        this.benchMode = benchMode;
    }
}
