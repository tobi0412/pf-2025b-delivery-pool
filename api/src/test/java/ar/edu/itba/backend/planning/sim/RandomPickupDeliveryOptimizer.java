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
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * Baseline inferior: asignación aleatoria válida (cota de sanidad).
 */
public final class RandomPickupDeliveryOptimizer {

    private final PlanningProposalPostProcessor postProcessor;

    public RandomPickupDeliveryOptimizer() {
        this.postProcessor = new PlanningProposalPostProcessor(new RefillGateEvaluator());
    }

    public PlanningResult optimize(PlanningOptimizationInput input, TravelCostsEstimator estimator) {
        if (input.agents().isEmpty() || input.shipments().isEmpty()) {
            return new PlanningResult(List.of());
        }

        List<PlanningShipmentSnapshot> shuffled = new ArrayList<>(input.shipments());
        long seed = input.optimizationClock().toLocalTime().toSecondOfDay();
        Collections.shuffle(shuffled, new Random(seed));

        Map<Long, Integer> load = new HashMap<>();
        for (PlanningAgentSnapshot a : input.agents()) {
            load.put(a.riderId(), a.activeOrderCount());
        }

        List<PlanningProposal> raw = new ArrayList<>();
        Set<Long> assigned = new HashSet<>();

        for (PlanningShipmentSnapshot s : shuffled) {
            List<PlanningAgentSnapshot> candidates = new ArrayList<>();
            for (PlanningAgentSnapshot a : input.agents()) {
                if (load.getOrDefault(a.riderId(), 0) < input.maxActiveOrdersPerRider()) {
                    candidates.add(a);
                }
            }
            if (candidates.isEmpty()) {
                continue;
            }
            PlanningAgentSnapshot pick = candidates.get(new Random(seed + s.orderId()).nextInt(candidates.size()));
            if (assigned.add(s.orderId())) {
                raw.add(new PlanningProposal(s.orderId(), pick.riderId()));
                load.put(pick.riderId(), load.getOrDefault(pick.riderId(), 0) + 1);
            }
        }

        List<PlanningProposal> validated = postProcessor.filter(raw, input);
        return new PlanningResult(
            validated,
            new PlanningRunStats("random", shuffled.size(), raw.size(), validated.size(), false, false, 0, 0, 0)
        );
    }
}
