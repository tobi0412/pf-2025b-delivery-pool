package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.planning.config.PlanningProperties;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Acumula trace por corrida en modo bench (ThreadLocal).
 */
@Component
public class PlanningBenchTraceCollector {

    private final PlanningProperties props;
    private final ThreadLocal<PlanningBenchTrace.Builder> active = new ThreadLocal<>();

    public PlanningBenchTraceCollector(PlanningProperties props) {
        this.props = props;
    }

    /** Para tests unitarios que instancian el post-processor sin Spring. */
    public static PlanningBenchTraceCollector noop() {
        var props = new PlanningProperties();
        props.setBenchMode(false);
        return new PlanningBenchTraceCollector(props);
    }

    public boolean isEnabled() {
        return props.isBenchMode();
    }

    public void begin(long poolId, String runId) {
        if (!props.isBenchMode()) {
            return;
        }
        String id = runId != null && !runId.isBlank() ? runId : UUID.randomUUID().toString();
        active.set(new PlanningBenchTrace.Builder(id, poolId));
    }

    public void recordPrefetch(List<Long> orderIds) {
        var b = active.get();
        if (b != null) {
            b.recordPrefetch(orderIds);
        }
    }

    public void recordBatch(List<Long> orderIds) {
        var b = active.get();
        if (b != null) {
            b.recordBatch(orderIds);
        }
    }

    public void recordReject(long orderId, long riderId, String reason) {
        var b = active.get();
        if (b != null) {
            b.recordReject(orderId, riderId, reason);
        }
    }

    public void recordProposal(long orderId, long riderId) {
        var b = active.get();
        if (b != null) {
            b.recordProposal(orderId, riderId);
        }
    }

    public Optional<PlanningBenchTrace> finish() {
        var b = active.get();
        active.remove();
        if (b == null) {
            return Optional.empty();
        }
        return Optional.of(b.build());
    }

    public void clear() {
        active.remove();
    }
}
