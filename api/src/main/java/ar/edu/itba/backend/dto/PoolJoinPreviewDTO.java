package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolJoinPreviewDTO(
    @JsonProperty("pool_id") Long poolId,
    @JsonProperty("pool_name") String poolName,
    @JsonProperty("invitee_type") String inviteeType,
    @JsonProperty("terms_version") String termsVersion,
    @JsonProperty("terms_text") String termsText
) {
}
