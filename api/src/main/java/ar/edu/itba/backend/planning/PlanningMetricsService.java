package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.dto.PlanningRunReportDTO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Métricas y logs estructurados por corrida (optimizador.md §9, §13.1).
 */
@Service
public class PlanningMetricsService {

    private static final Logger log = LoggerFactory.getLogger(PlanningMetricsService.class);

    private final ConcurrentHashMap<Long, PlanningRunReport> lastRunByPool = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, PlanningBenchTrace> lastTraceByPool = new ConcurrentHashMap<>();
    private final ThreadLocal<AtomicReference<Map<String, Integer>>> matrixReasons = new ThreadLocal<>();

    public void beginMatrixTracking() {
        matrixReasons.set(new AtomicReference<>(new ConcurrentHashMap<>()));
    }

    public void recordMatrixInfeasible(String reason) {
        AtomicReference<Map<String, Integer>> ref = matrixReasons.get();
        if (ref != null) {
            ref.get().merge(reason, 1, Integer::sum);
        }
    }

    public Map<String, Integer> drainMatrixReasons() {
        AtomicReference<Map<String, Integer>> ref = matrixReasons.get();
        matrixReasons.remove();
        if (ref == null) {
            return Map.of();
        }
        return Map.copyOf(ref.get());
    }

    public PlanningRunStats enrichWithWaitStats(
        List<PlanningShipmentSnapshot> shipments,
        LocalDateTime now,
        PlanningRunStats base
    ) {
        List<Double> waits = new ArrayList<>();
        for (PlanningShipmentSnapshot s : shipments) {
            if (s.creationDate() != null) {
                waits.add((double) Math.max(0, Duration.between(s.creationDate(), now).toMinutes()));
            }
        }
        if (waits.isEmpty()) {
            return base;
        }
        Collections.sort(waits);
        double p50 = percentile(waits, 50);
        double p95 = percentile(waits, 95);
        return new PlanningRunStats(
            base.optimizerUsed(),
            base.batchSize(),
            base.proposalsBeforeValidation(),
            base.proposalsAfterValidation(),
            base.externalPlannerCalled(),
            base.fellBackToLocalGreedy(),
            base.routingCallsUsed(),
            p50,
            p95
        );
    }

    public void recordRun(PlanningRunReport report) {
        lastRunByPool.put(report.poolId(), report);
        logRun(report);
    }

    public void recordBenchTrace(long poolId, PlanningBenchTrace trace) {
        lastTraceByPool.put(poolId, trace);
    }

    public Optional<PlanningBenchTrace> getLastTrace(long poolId) {
        return Optional.ofNullable(lastTraceByPool.get(poolId));
    }

    public void logRun(PlanningRunReport report) {
        log.info(
            "planning_metrics pool={} optimizer={} ready_total={} prefetch={} fetched={} batch={} "
                + "proposals={}/{} persisted={} failed={} external={} fallback={} routing_calls={} "
                + "cluster={} wait_p50={} wait_p95={} matrix_rejects={} assign_failures={}",
            report.poolId(),
            report.optimizerUsed(),
            report.readyTotalInPool(),
            report.prefetchLimit(),
            report.pendingFetched(),
            report.batchSize(),
            report.proposalsAfterValidation(),
            report.proposalsBeforeValidation(),
            report.assignPersisted(),
            report.assignFailed(),
            report.externalPlannerCalled(),
            report.fellBackToLocalGreedy(),
            report.routingCallsUsed(),
            report.primaryClusterCell(),
            String.format("%.1f", report.pendingWaitP50Minutes()),
            String.format("%.1f", report.pendingWaitP95Minutes()),
            report.matrixInfeasibleReasons(),
            report.assignFailureReasons()
        );
    }

    public void logRun(long poolId, PlanningRunStats stats, int pendingFetched) {
        log.info(
            "planning_metrics pool={} optimizer={} pending_fetched={} batch={} proposals={}/{} "
                + "external={} fallback_greedy={} routing_calls={} wait_p50_min={} wait_p95_min={}",
            poolId,
            stats.optimizerUsed(),
            pendingFetched,
            stats.batchSize(),
            stats.proposalsAfterValidation(),
            stats.proposalsBeforeValidation(),
            stats.externalPlannerCalled(),
            stats.fellBackToLocalGreedy(),
            stats.routingCallsUsed(),
            String.format("%.1f", stats.pendingWaitP50Minutes()),
            String.format("%.1f", stats.pendingWaitP95Minutes())
        );
    }

    public Optional<PlanningRunReport> getLastRun(long poolId) {
        return Optional.ofNullable(lastRunByPool.get(poolId));
    }

    public PlanningRunReportDTO toDto(PlanningRunReport report) {
        return toDto(report, false);
    }

    public PlanningRunReportDTO toDto(PlanningRunReport report, boolean includeTrace) {
        var traceDto = includeTrace
            ? getLastTrace(report.poolId()).map(ar.edu.itba.backend.dto.PlanningBenchTraceDTO::from)
            : Optional.<ar.edu.itba.backend.dto.PlanningBenchTraceDTO>empty();
        return new PlanningRunReportDTO(
            report.poolId(),
            report.completedAt(),
            report.optimizerUsed(),
            report.readyTotalInPool(),
            report.prefetchLimit(),
            report.pendingFetched(),
            report.batchSize(),
            report.proposalsBeforeValidation(),
            report.proposalsAfterValidation(),
            report.assignPersisted(),
            report.assignFailed(),
            report.externalPlannerCalled(),
            report.fellBackToLocalGreedy(),
            report.routingCallsUsed(),
            report.pendingWaitP50Minutes(),
            report.pendingWaitP95Minutes(),
            report.primaryClusterCell(),
            report.assignFailureReasons(),
            report.matrixInfeasibleReasons(),
            traceDto.orElse(null)
        );
    }

    private static double percentile(List<Double> sorted, int p) {
        if (sorted.isEmpty()) {
            return 0;
        }
        int idx = (int) Math.ceil(p / 100.0 * sorted.size()) - 1;
        idx = Math.max(0, Math.min(idx, sorted.size() - 1));
        return sorted.get(idx);
    }
}
