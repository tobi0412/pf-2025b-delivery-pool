package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record PoolHealthMetricsDTO(
    @JsonProperty("delivered_count") long deliveredCount,
    @JsonProperty("cancelled_count") long cancelledCount,
    @JsonProperty("shift_reserved_count") long shiftReservedCount,
    @JsonProperty("shift_completed_count") long shiftCompletedCount,
    @JsonProperty("shift_completion_rate") Double shiftCompletionRate,
    @JsonProperty("riders_cash_blocked_count") long ridersCashBlockedCount,
    @JsonProperty("orders_abandoned_count") long ordersAbandonedCount,
    @JsonProperty("orders_reassigned_count") long ordersReassignedCount,
    @JsonProperty("penalties_total") BigDecimal penaltiesTotal,
    @JsonProperty("planning_wait_p50_minutes") Double planningWaitP50Minutes,
    @JsonProperty("planning_wait_p95_minutes") Double planningWaitP95Minutes,
    @JsonProperty("planning_snapshot_at") LocalDateTime planningSnapshotAt,
    @JsonProperty("planning_runs_in_period") long planningRunsInPeriod
) {}
