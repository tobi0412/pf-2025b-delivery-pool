package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record AdminProfileDTO(
    @JsonProperty("auth_user_id") String authUserId,
    @JsonProperty("email") String email,
    @JsonProperty("name") String name,
    @JsonProperty("payout_cbu") String payoutCbu,
    @JsonProperty("payout_alias") String payoutAlias
) {
}
