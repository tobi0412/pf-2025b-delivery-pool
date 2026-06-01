package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record ShiftCheckInDTO(
    @JsonProperty("latitude") Double latitude,
    @JsonProperty("longitude") Double longitude
) {
}
