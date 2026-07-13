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
import ar.edu.itba.backend.util.GeoUtils;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Baseline: pedido más antiguo → rider disponible más cercano al comercio.
 */
public final class NearestNeighborPickupDeliveryOptimizer {

    private final PlanningProposalPostProcessor postProcessor;

    public NearestNeighborPickupDeliveryOptimizer() {
        this.postProcessor = new PlanningProposalPostProcessor(new RefillGateEvaluator());
    }

    public PlanningResult optimize(PlanningOptimizationInput input, TravelCostsEstimator estimator) {
        if (input.agents().isEmpty() || input.shipments().isEmpty()) {
            return new PlanningResult(List.of());
        }

        List<PlanningShipmentSnapshot> sorted = input.shipments().stream()
            .sorted(Comparator.comparing(PlanningShipmentSnapshot::creationDate))
            .toList();

        Map<Long, Integer> load = new HashMap<>();
        for (PlanningAgentSnapshot a : input.agents()) {
            load.put(a.riderId(), a.activeOrderCount());
        }

        List<PlanningProposal> raw = new ArrayList<>();
        Set<Long> assigned = new HashSet<>();

        for (PlanningShipmentSnapshot s : sorted) {
            Long bestRider = null;
            double bestDist = Double.MAX_VALUE;
            for (PlanningAgentSnapshot a : input.agents()) {
                int current = load.getOrDefault(a.riderId(), 0);
                if (current >= input.maxActiveOrdersPerRider()) {
                    continue;
                }
                double d = GeoUtils.distanceMeters(
                    a.latitude(), a.longitude(),
                    s.pickupLatitude(), s.pickupLongitude()
                );
                if (d < bestDist) {
                    bestDist = d;
                    bestRider = a.riderId();
                }
            }
            if (bestRider != null && assigned.add(s.orderId())) {
                raw.add(new PlanningProposal(s.orderId(), bestRider));
                load.put(bestRider, load.getOrDefault(bestRider, 0) + 1);
            }
        }

        List<PlanningProposal> validated = postProcessor.filter(raw, input);
        return new PlanningResult(
            validated,
            new PlanningRunStats("nearest", sorted.size(), raw.size(), validated.size(), false, false, 0, 0, 0)
        );
    }
}
