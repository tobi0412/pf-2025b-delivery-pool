package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.LiquidationStatus;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDateTime;

public record LiquidationDTO(
    Long id,
    @JsonProperty("pool_id") Long poolId,
    @JsonProperty("period_start") LocalDateTime periodStart,
    @JsonProperty("period_end") LocalDateTime periodEnd,
    LiquidationStatus status,
    @JsonProperty("created_at") LocalDateTime createdAt,
    @JsonProperty("closed_at") LocalDateTime closedAt
) {
}
