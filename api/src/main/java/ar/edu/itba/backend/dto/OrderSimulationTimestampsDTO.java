package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.Instant;

/**
 * Ajuste de timestamps para bench (solo con {@code APP_PLANNING_BENCH_MODE=true}).
 */
public record OrderSimulationTimestampsDTO(
    @JsonProperty("creationDate") Instant creationDate,
    @JsonProperty("estimatedReadyTime") Instant estimatedReadyTime
) {}
