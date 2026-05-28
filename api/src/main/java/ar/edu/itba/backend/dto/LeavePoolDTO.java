package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record LeavePoolDTO(
    /** Opcional si hay un solo comercio. */
    @JsonProperty("business_id") Long businessId
) {
}
