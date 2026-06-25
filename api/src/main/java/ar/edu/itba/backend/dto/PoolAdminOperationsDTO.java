package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record PoolAdminOperationsDTO(
    @JsonProperty("delivered_count") long deliveredCount,
    @JsonProperty("cancelled_count") long cancelledCount,
    @JsonProperty("success_rate") Double successRate,
    @JsonProperty("ready_backlog_count") long readyBacklogCount,
    @JsonProperty("planning_wait_p50_minutes") Double planningWaitP50Minutes,
    @JsonProperty("planning_wait_p95_minutes") Double planningWaitP95Minutes,
    @JsonProperty("orders_by_hour") List<HourlyCountDTO> ordersByHour,
    @JsonProperty("geocode_failed_count") long geocodeFailedCount
) {}
