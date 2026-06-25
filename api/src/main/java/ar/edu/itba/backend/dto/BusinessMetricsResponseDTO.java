package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record BusinessMetricsResponseDTO(
    @JsonProperty("period") PoolMetricsPeriodDTO period,
    @JsonProperty("operational") BusinessOperationalMetricsDTO operational,
    @JsonProperty("financial") BusinessFinancialMetricsDTO financial,
    @JsonProperty("cash") BusinessCashMetricsDTO cash,
    @JsonProperty("trust") BusinessTrustMetricsDTO trust
) {}
