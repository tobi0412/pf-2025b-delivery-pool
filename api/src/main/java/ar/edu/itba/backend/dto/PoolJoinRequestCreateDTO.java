package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;

public record PoolJoinRequestCreateDTO(
    @JsonProperty("business_id") Long businessId,
    @JsonProperty("message") String message,
    @JsonProperty("terms_version") String termsVersion,
    @NotNull @JsonProperty("terms_accepted") Boolean termsAccepted
) {}
