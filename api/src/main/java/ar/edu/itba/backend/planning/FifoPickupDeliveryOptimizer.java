package ar.edu.itba.backend.planning;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Optimizador determinístico FIFO (§7.1 {@code none}): asigna por antigüedad al rider con menor carga.
 */
@Component
public class FifoPickupDeliveryOptimizer {

    private final PlanningBatchRanker batchRanker;
    private final PlanningProposalPostProcessor postProcessor;

    public FifoPickupDeliveryOptimizer(PlanningBatchRanker batchRanker, PlanningProposalPostProcessor postProcessor) {
        this.batchRanker = batchRanker;
        this.postProcessor = postProcessor;
    }

    public PlanningResult optimize(PlanningOptimizationInput input, TravelCostsEstimator estimator) {
        if (input.agents().isEmpty() || input.shipments().isEmpty()) {
            return new PlanningResult(List.of());
        }

        var now = input.optimizationClock();
        var policies = input.policiesSnapshot();
        List<PlanningShipmentSnapshot> batch = batchRanker.buildAssignmentBatch(
            input.shipments().stream().sorted(Comparator.comparing(PlanningShipmentSnapshot::creationDate)).toList(),
            input.agents(),
            policies,
            now,
            input.maxBatchSize(),
            input.fairnessReservedSlots()
        );

        Map<Long, Integer> load = new HashMap<>();
        for (PlanningAgentSnapshot a : input.agents()) {
            load.put(a.riderId(), a.activeOrderCount());
        }

        List<PlanningProposal> raw = new ArrayList<>();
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
            if (bestRider != null) {
                raw.add(new PlanningProposal(s.orderId(), bestRider));
                load.put(bestRider, bestLoad + 1);
            }
        }

        List<PlanningProposal> validated = postProcessor.filter(raw, input);
        return new PlanningResult(
            validated,
            new PlanningRunStats("fifo", batch.size(), raw.size(), validated.size(), false, false, 0, 0, 0)
        );
    }
}
