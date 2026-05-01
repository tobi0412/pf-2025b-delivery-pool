package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;

public record RiderAvailabilityDTO(
    @JsonProperty("available")
    @NotNull
    Boolean available
) {
}
