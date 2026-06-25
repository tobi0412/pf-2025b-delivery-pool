package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record BusinessTrustMetricsDTO(
    @JsonProperty("riders_on_shift_now") long ridersOnShiftNow,
    @JsonProperty("riders_active_in_pool") long ridersActiveInPool,
    @JsonProperty("peak_hour_coverage_pct") Double peakHourCoveragePct,
    @JsonProperty("assignment_time_trend") String assignmentTimeTrend
) {}
