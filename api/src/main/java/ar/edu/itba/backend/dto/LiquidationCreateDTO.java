package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDateTime;

public record LiquidationCreateDTO(
    @NotNull @JsonProperty("pool_id") Long poolId,
    @NotNull @JsonProperty("period_start") LocalDateTime periodStart,
    @NotNull @JsonProperty("period_end") LocalDateTime periodEnd
) {
}
