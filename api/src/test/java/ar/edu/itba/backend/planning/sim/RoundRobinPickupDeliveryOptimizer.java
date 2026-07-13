package ar.edu.itba.backend.planning.sim;

import ar.edu.itba.backend.planning.PlanningAgentSnapshot;
import ar.edu.itba.backend.planning.PlanningOptimizationInput;
import ar.edu.itba.backend.planning.PlanningProposal;
import ar.edu.itba.backend.planning.PlanningProposalPostProcessor;
import ar.edu.itba.backend.planning.PlanningResult;
import ar.edu.itba.backend.planning.PlanningRunStats;
import ar.edu.itba.backend.planning.PlanningShipmentSnapshot;
import ar.edu.itba.backend.planning.RefillGateEvaluator;
import ar.edu.itba.backend.planning.TravelCostsEstimator;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Baseline: reparto cíclico de riders sin mirar distancia.
 */
public final class RoundRobinPickupDeliveryOptimizer {

    private final PlanningProposalPostProcessor postProcessor;

    public RoundRobinPickupDeliveryOptimizer() {
        this.postProcessor = new PlanningProposalPostProcessor(new RefillGateEvaluator());
    }

    public PlanningResult optimize(PlanningOptimizationInput input, TravelCostsEstimator estimator) {
        if (input.agents().isEmpty() || input.shipments().isEmpty()) {
            return new PlanningResult(List.of());
        }

        List<PlanningAgentSnapshot> agents = new ArrayList<>(input.agents());
        agents.sort(Comparator.comparingLong(PlanningAgentSnapshot::riderId));

        List<PlanningShipmentSnapshot> sorted = input.shipments().stream()
            .sorted(Comparator.comparing(PlanningShipmentSnapshot::creationDate))
            .toList();

        Map<Long, Integer> load = new HashMap<>();
        for (PlanningAgentSnapshot a : agents) {
            load.put(a.riderId(), a.activeOrderCount());
        }

        List<PlanningProposal> raw = new ArrayList<>();
        Set<Long> assigned = new HashSet<>();
        int rr = 0;

        for (PlanningShipmentSnapshot s : sorted) {
            Long chosen = null;
            for (int attempt = 0; attempt < agents.size(); attempt++) {
                PlanningAgentSnapshot a = agents.get((rr + attempt) % agents.size());
                int current = load.getOrDefault(a.riderId(), 0);
                if (current < input.maxActiveOrdersPerRider()) {
                    chosen = a.riderId();
                    rr = (rr + attempt + 1) % agents.size();
                    break;
                }
            }
            if (chosen != null && assigned.add(s.orderId())) {
                raw.add(new PlanningProposal(s.orderId(), chosen));
                load.put(chosen, load.getOrDefault(chosen, 0) + 1);
            }
        }

        List<PlanningProposal> validated = postProcessor.filter(raw, input);
        return new PlanningResult(
            validated,
            new PlanningRunStats("round_robin", sorted.size(), raw.size(), validated.size(), false, false, 0, 0, 0)
        );
    }
}
