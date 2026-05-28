package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record PoolPayoutInfoDTO(
    @JsonProperty("pool_id") long poolId,
    @JsonProperty("admin_payout_cbu") String adminPayoutCbu,
    @JsonProperty("admin_payout_alias") String adminPayoutAlias,
    @JsonProperty("my_payout_cbu") String myPayoutCbu,
    @JsonProperty("my_payout_alias") String myPayoutAlias,
    @JsonProperty("rider_payouts") List<PoolPayoutRiderLineDTO> riderPayouts,
    @JsonProperty("business_payouts") List<PoolPayoutBusinessLineDTO> businessPayouts
) {
}
