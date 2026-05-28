package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;

public record PoolHonorarioPatchDTO(
    @JsonProperty("hourly_rate")
    BigDecimal hourlyRate,
    @JsonProperty("cost_equal_share_ratio")
    BigDecimal costEqualShareRatio
) {
}
