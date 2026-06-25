package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolAdminMetricsResponseDTO(
    @JsonProperty("period") PoolMetricsPeriodDTO period,
    @JsonProperty("operations") PoolAdminOperationsDTO operations,
    @JsonProperty("capacity") PoolAdminCapacityDTO capacity,
    @JsonProperty("quality") PoolAdminQualityDTO quality,
    @JsonProperty("equity") PoolAdminEquityDTO equity,
    @JsonProperty("financial") PoolAdminFinancialDTO financial,
    @JsonProperty("governance") PoolAdminGovernanceDTO governance
) {}
