package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolGeoDTO(
    @JsonProperty("center_latitude") Double centerLatitude,
    @JsonProperty("center_longitude") Double centerLongitude,
    @JsonProperty("operation_radius_meters") Integer operationRadiusMeters
) {}
