package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolPayoutBusinessLineDTO(
    @JsonProperty("business_id") long businessId,
    @JsonProperty("business_name") String businessName,
    @JsonProperty("payout_cbu") String payoutCbu,
    @JsonProperty("payout_alias") String payoutAlias
) {
}
