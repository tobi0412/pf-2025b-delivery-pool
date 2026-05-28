package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Parada de entrega/retiro en el pool (solo coordenadas y etiqueta opaca). */
public record PoolMapStopPinDTO(
    @JsonProperty("label") String label,
    @JsonProperty("latitude") double latitude,
    @JsonProperty("longitude") double longitude,
    @JsonProperty("kind") String kind,
    @JsonProperty("is_own") boolean own,
    @JsonProperty("status") String status
) {}
