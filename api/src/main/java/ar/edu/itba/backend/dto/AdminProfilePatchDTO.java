package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record AdminProfilePatchDTO(
    @JsonProperty("name") String name,
    @JsonProperty("payout_cbu") String payoutCbu,
    @JsonProperty("payout_alias") String payoutAlias
) {
}
