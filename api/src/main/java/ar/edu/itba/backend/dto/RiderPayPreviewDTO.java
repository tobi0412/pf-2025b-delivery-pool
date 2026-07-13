package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.RiderPaySnapshot;
import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record RiderPayPreviewDTO(
    @JsonProperty("pool_id")
    Long poolId,
    @JsonProperty("liquidation_id")
    Long liquidationId,
    @JsonProperty("period_start")
    LocalDateTime periodStart,
    @JsonProperty("period_end")
    LocalDateTime periodEnd,
    @JsonProperty("fleet_total_cost")
    BigDecimal fleetTotalCost,
    @JsonProperty("platform_fee_period")
    BigDecimal platformFeePeriod,
    @JsonProperty("platform_usage")
    RiderPaySnapshot.PlatformUsageBreakdown platformUsage,
    @JsonProperty("pool_total_cost")
    @JsonAlias("costo_total_pool")
    BigDecimal poolTotalCost,
    @JsonProperty("equal_share_ratio")
    BigDecimal equalShareRatio,
    @JsonProperty("reconciliation_ok")
    boolean reconciliationOk,
    @JsonProperty("hour_policy")
    String hourPolicy,
    @JsonProperty("dynamic_fallback")
    String dynamicFallback,
    @JsonProperty("preview")
    boolean preview,
    @JsonProperty("riders")
    List<RiderPaySnapshot.RiderPayLine> riders,
    @JsonProperty("businesses")
    List<RiderPaySnapshot.BusinessCostLine> businesses,
    @JsonProperty("adjustments")
    List<RiderPaySnapshot.AdjustmentLine> adjustments
) {

    public static RiderPayPreviewDTO fromSnapshot(RiderPaySnapshot snapshot, boolean preview) {
        return new RiderPayPreviewDTO(
            snapshot.poolId(),
            snapshot.liquidationId(),
            snapshot.periodStart(),
            snapshot.periodEnd(),
            snapshot.fleetTotalCost(),
            snapshot.platformFeePeriod(),
            snapshot.platformUsage(),
            snapshot.poolTotalCost(),
            snapshot.equalShareRatio(),
            snapshot.reconciliationOk(),
            snapshot.hourPolicy(),
            snapshot.dynamicFallback(),
            preview,
            snapshot.riders(),
            snapshot.businesses(),
            snapshot.adjustments()
        );
    }
}
