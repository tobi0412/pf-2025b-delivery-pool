package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Matriz riders×shipments: haversine en bloque + routing en celdas dudosas (§13.10).
 */
@Component
public class PlanningReducedCostMatrix {

    private static final double INFEASIBLE = 1e15;

    private final PlanningPairEligibilityChecker pairEligibility;
    private final PlanningMetricsService metricsService;

    public PlanningReducedCostMatrix(
        PlanningPairEligibilityChecker pairEligibility,
        PlanningMetricsService metricsService
    ) {
        this.pairEligibility = pairEligibility;
        this.metricsService = metricsService;
    }

    public record BuildResult(double[][] costMatrix, int routingCallsUsed) {}

    public BuildResult build(
        List<LocalBatchMatchingOptimizer.AgentMut> agents,
        List<PlanningShipmentSnapshot> shipments,
        PlanningOptimizationInput input,
        TravelCostsEstimator estimator,
        PlanningPoliciesSnapshot policies,
        LocalDateTime now,
        RefillGateEvaluator refillGateEvaluator,
        Map<Long, List<PlanningActiveLeg>> mutPlans,
        int routingCallsSoFar
    ) {
        int riders = agents.size();
        int cols = shipments.size();
        double[][] matrix = new double[riders][cols];
        int calls = routingCallsSoFar;
        Map<String, Double> cache = new HashMap<>();
        PlanningPoolContext pool = input.poolContext();
        double doubtRatio = policies.matrixRoutingDoubtRatio();
        int discount = policies.sameBusinessDiscountMeters();

        for (int i = 0; i < riders; i++) {
            if (input.enforceRoutingBudget()
                && estimator.countsTowardRoutingBudget()
                && calls >= input.maxRoutingCalls()) {
                for (int j = 0; j < cols; j++) {
                    matrix[i][j] = INFEASIBLE;
                    metricsService.recordMatrixInfeasible("routing_budget");
                }
                continue;
            }
            LocalBatchMatchingOptimizer.AgentMut agent = agents.get(i);
            if (agent.active() >= input.maxActiveOrdersPerRider()) {
                for (int j = 0; j < cols; j++) {
                    matrix[i][j] = INFEASIBLE;
                    metricsService.recordMatrixInfeasible("rider_at_capacity");
                }
                continue;
            }
            PlanningAgentSnapshot snap = LocalBatchMatchingOptimizer.toSnapshot(agent);
            List<PlanningActiveLeg> legs = mutPlans.getOrDefault(agent.riderId(), List.of());

            for (int j = 0; j < cols; j++) {
                if (input.enforceRoutingBudget()
                    && estimator.countsTowardRoutingBudget()
                    && calls >= input.maxRoutingCalls()) {
                    matrix[i][j] = INFEASIBLE;
                    metricsService.recordMatrixInfeasible("routing_budget");
                    continue;
                }
                PlanningShipmentSnapshot shipment = shipments.get(j);

                Optional<String> pairReject = pairEligibility.rejectReason(snap, shipment, pool);
                if (pairReject.isPresent()) {
                    matrix[i][j] = INFEASIBLE;
                    metricsService.recordMatrixInfeasible(pairReject.get());
                    continue;
                }

                if (RefillGateEvaluator.requiresStrictRefill(agent.active(), agent.initialActive(), legs)) {
                    // Refill real: ya hay viaje / retiro en curso; gates §6.8.
                    Optional<String> refillReject = refillGateEvaluator.evaluateRefill(
                        policies, snap, shipment, legs, now, estimator, calls, input
                    );
                    if (refillReject.isPresent()) {
                        matrix[i][j] = INFEASIBLE;
                        metricsService.recordMatrixInfeasible(refillReject.get());
                        continue;
                    }
                } else {
                    // Idle o llenado de pickups pendientes: sin frecuencia/desvío de refill.
                    if (agent.active() > 0 && !agent.gpsFresh()) {
                        matrix[i][j] = INFEASIBLE;
                        metricsService.recordMatrixInfeasible("stale_gps");
                        continue;
                    }
                    Optional<String> assignReject = refillGateEvaluator.evaluateAssignment(
                        policies, snap, shipment, legs, now
                    );
                    if (assignReject.isPresent()) {
                        matrix[i][j] = INFEASIBLE;
                        metricsService.recordMatrixInfeasible(assignReject.get());
                        continue;
                    }
                }

                String key = agent.riderId() + ":" + shipment.orderId() + ":" + agent.lat() + ":" + agent.lon();
                Double cached = cache.get(key);
                if (cached != null) {
                    matrix[i][j] = applyBusinessDiscount(cached, agent, shipment, legs, discount);
                    continue;
                }

                double haversineCost = haversineShipmentMeters(agent.lat(), agent.lon(), shipment);
                double score = haversineCost + (double) input.loadPenaltyMeters() * agent.active();

                boolean doubtful = estimator.countsTowardRoutingBudget()
                    && haversineCost > doubtRatio * input.loadPenaltyMeters();
                if (doubtful) {
                    Optional<PlanningAssignmentCost.CostEstimate> routed = PlanningAssignmentCost.estimateShipmentMeters(
                        estimator,
                        agent.lat(),
                        agent.lon(),
                        shipment,
                        calls,
                        input.maxRoutingCalls(),
                        input.enforceRoutingBudget()
                    );
                    if (routed.isPresent()) {
                        calls += routed.get().routingCallsUsed();
                        score = routed.get().totalMeters() + (double) input.loadPenaltyMeters() * agent.active();
                    }
                }

                score = applyBusinessDiscount(score, agent, shipment, legs, discount);
                cache.put(key, score);
                matrix[i][j] = score;
            }
        }
        return new BuildResult(matrix, calls - routingCallsSoFar);
    }

    private static double haversineShipmentMeters(double fromLat, double fromLon, PlanningShipmentSnapshot shipment) {
        double total = GeoUtils.distanceMeters(
            fromLat, fromLon, shipment.pickupLatitude(), shipment.pickupLongitude()
        );
        if (shipment.destinationLatitude() != null && shipment.destinationLongitude() != null) {
            total += GeoUtils.distanceMeters(
                shipment.pickupLatitude(),
                shipment.pickupLongitude(),
                shipment.destinationLatitude(),
                shipment.destinationLongitude()
            );
        }
        return total;
    }

    private static double applyBusinessDiscount(
        double score,
        LocalBatchMatchingOptimizer.AgentMut agent,
        PlanningShipmentSnapshot shipment,
        List<PlanningActiveLeg> legs,
        int discountMeters
    ) {
        if (discountMeters <= 0) {
            return score;
        }
        for (PlanningActiveLeg leg : legs) {
            if (leg.businessId() == shipment.businessId()) {
                return Math.max(0, score - discountMeters);
            }
        }
        return score;
    }
}
