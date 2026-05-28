package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * Resultado de purga de pedidos terminales en modo bench (optimizer-bench / demo).
 */
public record PoolBenchPurgeResultDTO(
    @JsonProperty("purged_count") int purgedCount
) {}
