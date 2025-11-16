package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record RiderLocationUpdateDTO(
    @JsonProperty("latitude")
    Double latitude,
    
    @JsonProperty("longitude")
    Double longitude
) {
}
