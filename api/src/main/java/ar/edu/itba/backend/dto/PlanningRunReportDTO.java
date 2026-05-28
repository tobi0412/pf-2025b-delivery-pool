package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDateTime;
import java.util.Map;

public record PlanningRunReportDTO(
    @JsonProperty("pool_id") long poolId,
    @JsonProperty("completed_at") LocalDateTime completedAt,
    @JsonProperty("optimizer_used") String optimizerUsed,
    @JsonProperty("ready_total_in_pool") long readyTotalInPool,
    @JsonProperty("prefetch_limit") int prefetchLimit,
    @JsonProperty("pending_fetched") int pendingFetched,
    @JsonProperty("batch_size") int batchSize,
    @JsonProperty("proposals_before_validation") int proposalsBeforeValidation,
    @JsonProperty("proposals_after_validation") int proposalsAfterValidation,
    @JsonProperty("assign_persisted") int assignPersisted,
    @JsonProperty("assign_failed") int assignFailed,
    @JsonProperty("external_planner_called") boolean externalPlannerCalled,
    @JsonProperty("fell_back_to_local_greedy") boolean fellBackToLocalGreedy,
    @JsonProperty("routing_calls_used") int routingCallsUsed,
    @JsonProperty("pending_wait_p50_minutes") double pendingWaitP50Minutes,
    @JsonProperty("pending_wait_p95_minutes") double pendingWaitP95Minutes,
    @JsonProperty("primary_cluster_cell") String primaryClusterCell,
    @JsonProperty("assign_failure_reasons") Map<String, Integer> assignFailureReasons,
    @JsonProperty("matrix_infeasible_reasons") Map<String, Integer> matrixInfeasibleReasons,
    @JsonProperty("trace") PlanningBenchTraceDTO trace
) {}
