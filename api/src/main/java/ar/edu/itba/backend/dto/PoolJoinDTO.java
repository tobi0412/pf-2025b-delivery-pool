package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

public record PoolJoinDTO(
    @NotBlank String token,
    /** Opcional si el usuario tiene un solo comercio vinculado. */
    @JsonProperty("business_id") Long businessId,
    @JsonProperty("terms_version") String termsVersion,
    @JsonProperty("terms_accepted") Boolean termsAccepted
) {
}
