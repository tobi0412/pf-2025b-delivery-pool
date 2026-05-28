package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.planning.PlanningBenchTrace;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record PlanningBenchTraceDTO(
    @JsonProperty("run_id") String runId,
    @JsonProperty("pool_id") long poolId,
    @JsonProperty("prefetched_order_ids") List<Long> prefetchedOrderIds,
    @JsonProperty("batch_order_ids") List<Long> batchOrderIds,
    @JsonProperty("rejects") List<RejectDTO> rejects,
    @JsonProperty("proposals") List<ProposalDTO> proposals,
    @JsonProperty("truncated") boolean truncated
) {
    public record RejectDTO(
        @JsonProperty("order_id") long orderId,
        @JsonProperty("rider_id") long riderId,
        @JsonProperty("reason") String reason
    ) {}

    public record ProposalDTO(
        @JsonProperty("order_id") long orderId,
        @JsonProperty("rider_id") long riderId
    ) {}

    public static PlanningBenchTraceDTO from(PlanningBenchTrace trace) {
        return new PlanningBenchTraceDTO(
            trace.runId(),
            trace.poolId(),
            trace.prefetchedOrderIds(),
            trace.batchOrderIds(),
            trace.rejects().stream()
                .map(r -> new RejectDTO(r.orderId(), r.riderId(), r.reason()))
                .toList(),
            trace.proposals().stream()
                .map(p -> new ProposalDTO(p.orderId(), p.riderId()))
                .toList(),
            trace.truncated()
        );
    }
}
