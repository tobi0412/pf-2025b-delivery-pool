package ar.edu.itba.backend.planning;

import java.util.ArrayList;
import java.util.List;

/**
 * Trace estructurado de una corrida (modo bench).
 */
public final class PlanningBenchTrace {

    public static final int MAX_REJECTS = 500;
    public static final int MAX_IDS = 200;

    private final String runId;
    private final long poolId;
    private final List<Long> prefetchedOrderIds;
    private final List<Long> batchOrderIds;
    private final List<RejectEvent> rejects;
    private final List<ProposalEvent> proposals;
    private final boolean truncated;

    private PlanningBenchTrace(
        String runId,
        long poolId,
        List<Long> prefetchedOrderIds,
        List<Long> batchOrderIds,
        List<RejectEvent> rejects,
        List<ProposalEvent> proposals,
        boolean truncated
    ) {
        this.runId = runId;
        this.poolId = poolId;
        this.prefetchedOrderIds = List.copyOf(prefetchedOrderIds);
        this.batchOrderIds = List.copyOf(batchOrderIds);
        this.rejects = List.copyOf(rejects);
        this.proposals = List.copyOf(proposals);
        this.truncated = truncated;
    }

    public String runId() {
        return runId;
    }

    public long poolId() {
        return poolId;
    }

    public List<Long> prefetchedOrderIds() {
        return prefetchedOrderIds;
    }

    public List<Long> batchOrderIds() {
        return batchOrderIds;
    }

    public List<RejectEvent> rejects() {
        return rejects;
    }

    public List<ProposalEvent> proposals() {
        return proposals;
    }

    public boolean truncated() {
        return truncated;
    }

    public record RejectEvent(long orderId, long riderId, String reason) {}

    public record ProposalEvent(long orderId, long riderId) {}

    public static final class Builder {
        private final String runId;
        private final long poolId;
        private final List<Long> prefetched = new ArrayList<>();
        private final List<Long> batch = new ArrayList<>();
        private final List<RejectEvent> rejects = new ArrayList<>();
        private final List<ProposalEvent> proposals = new ArrayList<>();
        private boolean truncated;

        public Builder(String runId, long poolId) {
            this.runId = runId;
            this.poolId = poolId;
        }

        public void recordPrefetch(List<Long> orderIds) {
            addIds(prefetched, orderIds);
        }

        public void recordBatch(List<Long> orderIds) {
            addIds(batch, orderIds);
        }

        public void recordReject(long orderId, long riderId, String reason) {
            if (rejects.size() >= MAX_REJECTS) {
                truncated = true;
                return;
            }
            rejects.add(new RejectEvent(orderId, riderId, reason));
        }

        public void recordProposal(long orderId, long riderId) {
            if (proposals.size() >= MAX_IDS) {
                truncated = true;
                return;
            }
            proposals.add(new ProposalEvent(orderId, riderId));
        }

        public PlanningBenchTrace build() {
            return new PlanningBenchTrace(runId, poolId, prefetched, batch, rejects, proposals, truncated);
        }

        private void addIds(List<Long> target, List<Long> source) {
            for (Long id : source) {
                if (target.size() >= MAX_IDS) {
                    truncated = true;
                    return;
                }
                target.add(id);
            }
        }
    }
}
