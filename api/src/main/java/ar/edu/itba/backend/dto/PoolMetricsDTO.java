package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolMetricsDTO(
    @JsonProperty("period") PoolMetricsPeriodDTO period,
    @JsonProperty("business") BusinessOperationalMetricsDTO business,
    @JsonProperty("pool") PoolHealthMetricsDTO pool
) {}
