package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.Map;

/**
 * Cuerpo opcional de {@code POST /pools/{id}/planning/run} (bench / demo).
 */
public record PlanningRunRequestDTO(
    @JsonProperty("optimizer") String optimizer,
    @JsonProperty("policy_overrides") Map<String, Object> policyOverrides,
    @JsonProperty("run_id") String runId,
    @JsonProperty("simulation_now") java.time.Instant simulationNow
) {}
