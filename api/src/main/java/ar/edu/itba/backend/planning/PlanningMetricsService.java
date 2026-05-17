package ar.edu.itba.backend.planning;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Métricas y logs estructurados por corrida (optimizador.md §9).
 */
@Service
public class PlanningMetricsService {

    private static final Logger log = LoggerFactory.getLogger(PlanningMetricsService.class);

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

    private static double percentile(List<Double> sorted, int p) {
        if (sorted.isEmpty()) {
            return 0;
        }
        int idx = (int) Math.ceil(p / 100.0 * sorted.size()) - 1;
        idx = Math.max(0, Math.min(idx, sorted.size() - 1));
        return sorted.get(idx);
    }
}
