package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Pin de local en el pool (sin nombre ni dirección). */
public record PoolMapLocalePinDTO(
    @JsonProperty("label") String label,
    @JsonProperty("latitude") double latitude,
    @JsonProperty("longitude") double longitude,
    @JsonProperty("is_own") boolean own
) {}
