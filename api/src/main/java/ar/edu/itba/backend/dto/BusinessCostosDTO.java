package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.HonorarioSnapshot;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.util.List;

/** REQ 7 — costos del servicio por comercio. */
public record BusinessCostosDTO(
    @JsonProperty("liquidation_id")
    Long liquidationId,
    @JsonProperty("pool_id")
    Long poolId,
    @JsonProperty("costo_total_pool")
    BigDecimal costoTotalPool,
    @JsonProperty("equal_share_ratio")
    BigDecimal equalShareRatio,
    @JsonProperty("reconciliation_ok")
    boolean reconciliationOk,
    @JsonProperty("businesses")
    List<HonorarioSnapshot.BusinessHonorarioLine> businesses
) {

    public static BusinessCostosDTO fromSnapshot(HonorarioSnapshot snapshot) {
        return new BusinessCostosDTO(
            snapshot.liquidationId(),
            snapshot.poolId(),
            snapshot.costoTotalPool(),
            snapshot.equalShareRatio(),
            snapshot.reconciliationOk(),
            snapshot.businesses()
        );
    }
}
