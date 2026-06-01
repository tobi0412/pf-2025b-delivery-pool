package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDateTime;

public record PoolMetricsPeriodDTO(
    @JsonProperty("type") String type,
    @JsonProperty("start") LocalDateTime start,
    @JsonProperty("end") LocalDateTime end,
    @JsonProperty("liquidation_id") Long liquidationId
) {}
