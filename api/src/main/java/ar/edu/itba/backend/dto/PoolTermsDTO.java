package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolTermsDTO(
    @JsonProperty("pool_id") Long poolId,
    @JsonProperty("terms_version") String termsVersion,
    @JsonProperty("terms_text") String termsText
) {
}
