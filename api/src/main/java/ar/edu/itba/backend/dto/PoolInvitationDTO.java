package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDateTime;

public record PoolInvitationDTO(
    @JsonProperty("token") String token,
    @JsonProperty("pool_id") Long poolId,
    @JsonProperty("expires_at") LocalDateTime expiresAt,
    @JsonProperty("invitee_type") String inviteeType
) {
}
