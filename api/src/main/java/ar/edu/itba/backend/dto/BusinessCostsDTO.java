package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.RiderPaySnapshot;
import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.util.List;

/** REQ 7 — business service costs per liquidation period. */
public record BusinessCostsDTO(
    @JsonProperty("liquidation_id")
    Long liquidationId,
    @JsonProperty("pool_id")
    Long poolId,
    @JsonProperty("fleet_total_cost")
    BigDecimal fleetTotalCost,
    @JsonProperty("platform_fee_period")
    BigDecimal platformFeePeriod,
    @JsonProperty("pool_total_cost")
    @JsonAlias("costo_total_pool")
    BigDecimal poolTotalCost,
    @JsonProperty("equal_share_ratio")
    BigDecimal equalShareRatio,
    @JsonProperty("reconciliation_ok")
    boolean reconciliationOk,
    @JsonProperty("businesses")
    List<RiderPaySnapshot.BusinessCostLine> businesses
) {

    public static BusinessCostsDTO fromSnapshot(RiderPaySnapshot snapshot) {
        return new BusinessCostsDTO(
            snapshot.liquidationId(),
            snapshot.poolId(),
            snapshot.fleetTotalCost(),
            snapshot.platformFeePeriod(),
            snapshot.poolTotalCost(),
            snapshot.equalShareRatio(),
            snapshot.reconciliationOk(),
            snapshot.businesses()
        );
    }
}
