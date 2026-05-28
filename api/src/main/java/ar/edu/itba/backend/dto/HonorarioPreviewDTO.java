package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.HonorarioSnapshot;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record HonorarioPreviewDTO(
    @JsonProperty("pool_id")
    Long poolId,
    @JsonProperty("liquidation_id")
    Long liquidationId,
    @JsonProperty("period_start")
    LocalDateTime periodStart,
    @JsonProperty("period_end")
    LocalDateTime periodEnd,
    @JsonProperty("costo_total_pool")
    BigDecimal costoTotalPool,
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
    List<HonorarioSnapshot.RiderHonorarioLine> riders,
    @JsonProperty("businesses")
    List<HonorarioSnapshot.BusinessHonorarioLine> businesses,
    @JsonProperty("adjustments")
    List<HonorarioSnapshot.AdjustmentLine> adjustments
) {

    public static HonorarioPreviewDTO fromSnapshot(HonorarioSnapshot snapshot, boolean preview) {
        return new HonorarioPreviewDTO(
            snapshot.poolId(),
            snapshot.liquidationId(),
            snapshot.periodStart(),
            snapshot.periodEnd(),
            snapshot.costoTotalPool(),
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
