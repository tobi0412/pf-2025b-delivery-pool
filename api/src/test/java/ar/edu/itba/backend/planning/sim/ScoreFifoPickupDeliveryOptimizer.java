package ar.edu.itba.backend.planning.sim;

import ar.edu.itba.backend.planning.PlanningAgentSnapshot;
import ar.edu.itba.backend.planning.PlanningBatchRanker;
import ar.edu.itba.backend.planning.PlanningOptimizationInput;
import ar.edu.itba.backend.planning.PlanningProposal;
import ar.edu.itba.backend.planning.PlanningProposalPostProcessor;
import ar.edu.itba.backend.planning.PlanningResult;
import ar.edu.itba.backend.planning.PlanningRunStats;
import ar.edu.itba.backend.planning.PlanningShipmentSnapshot;
import ar.edu.itba.backend.planning.RefillGateEvaluator;
import ar.edu.itba.backend.planning.TravelCostsEstimator;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Batch rankeado por score compuesto (ranker) + rider de menor carga (como FIFO).
 * Aísla el valor del emparejamiento min-cost (LOCAL) frente al ranking solo.
 */
public final class ScoreFifoPickupDeliveryOptimizer {

    private final PlanningBatchRanker batchRanker;
    private final PlanningProposalPostProcessor postProcessor;

    public ScoreFifoPickupDeliveryOptimizer() {
        var refill = new RefillGateEvaluator();
        this.batchRanker = new PlanningBatchRanker();
        this.postProcessor = new PlanningProposalPostProcessor(refill);
    }

    public PlanningResult optimize(PlanningOptimizationInput input, TravelCostsEstimator estimator) {
        if (input.agents().isEmpty() || input.shipments().isEmpty()) {
            return new PlanningResult(List.of());
        }

        List<PlanningShipmentSnapshot> batch = batchRanker.buildAssignmentBatch(
            input.shipments().stream()
                .sorted(java.util.Comparator.comparing(PlanningShipmentSnapshot::creationDate))
                .toList(),
            input.agents(),
            input.policiesSnapshot(),
            input.optimizationClock(),
            input.maxBatchSize(),
            input.fairnessReservedSlots()
        );

        Map<Long, Integer> load = new HashMap<>();
        for (PlanningAgentSnapshot a : input.agents()) {
            load.put(a.riderId(), a.activeOrderCount());
        }

        List<PlanningProposal> raw = new ArrayList<>();
        Set<Long> assigned = new HashSet<>();

        for (PlanningShipmentSnapshot s : batch) {
            Long bestRider = null;
            int bestLoad = Integer.MAX_VALUE;
            for (PlanningAgentSnapshot a : input.agents()) {
                int current = load.getOrDefault(a.riderId(), 0);
                if (current >= input.maxActiveOrdersPerRider()) {
                    continue;
                }
                if (current < bestLoad) {
                    bestLoad = current;
                    bestRider = a.riderId();
                }
            }
            if (bestRider != null && assigned.add(s.orderId())) {
                raw.add(new PlanningProposal(s.orderId(), bestRider));
                load.put(bestRider, bestLoad + 1);
            }
        }

        List<PlanningProposal> validated = postProcessor.filter(raw, input);
        return new PlanningResult(
            validated,
            new PlanningRunStats("score_fifo", batch.size(), raw.size(), validated.size(), false, false, 0, 0, 0)
        );
    }
}
