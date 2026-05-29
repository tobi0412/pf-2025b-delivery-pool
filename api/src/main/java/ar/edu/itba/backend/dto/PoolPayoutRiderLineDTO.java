package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolPayoutRiderLineDTO(
    @JsonProperty("rider_id") long riderId,
    @JsonProperty("rider_name") String riderName,
    @JsonProperty("phone") String phone,
    @JsonProperty("payout_cbu") String payoutCbu,
    @JsonProperty("payout_alias") String payoutAlias
) {
}
