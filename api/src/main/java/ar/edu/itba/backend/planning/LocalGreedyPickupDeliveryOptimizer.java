package ar.edu.itba.backend.planning;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Macro-batch §4–5 + emparejamiento greedy §6.5 con gates de refill §6.8.
 */
@Component
public class LocalGreedyPickupDeliveryOptimizer {

    private static final Logger log = LoggerFactory.getLogger(LocalGreedyPickupDeliveryOptimizer.class);

    private final PlanningBatchRanker batchRanker;
    private final RefillGateEvaluator refillGateEvaluator;
    private final PlanningProposalPostProcessor postProcessor;

    public LocalGreedyPickupDeliveryOptimizer(
        PlanningBatchRanker batchRanker,
        RefillGateEvaluator refillGateEvaluator,
        PlanningProposalPostProcessor postProcessor
    ) {
        this.batchRanker = batchRanker;
        this.refillGateEvaluator = refillGateEvaluator;
        this.postProcessor = postProcessor;
    }

    public PlanningResult optimize(PlanningOptimizationInput input, TravelCostsEstimator estimator) {
        if (input.agents().isEmpty() || input.shipments().isEmpty()) {
            return new PlanningResult(List.of());
        }

        LocalDateTime now = input.optimizationClock();
        PlanningPoliciesSnapshot policies = input.policiesSnapshot();

        List<PlanningShipmentSnapshot> pendingOldest = input.shipments().stream()
            .sorted(java.util.Comparator.comparing(PlanningShipmentSnapshot::creationDate))
            .toList();

        List<PlanningShipmentSnapshot> batch = batchRanker.buildAssignmentBatch(
            pendingOldest,
            input.agents(),
            policies,
            now,
            input.maxBatchSize(),
            input.fairnessReservedSlots()
        );

        record Mut(
            long riderId,
            double lat,
            double lon,
            double gpsLat,
            double gpsLon,
            int active,
            boolean gpsFresh,
            LocalDateTime lastAssignmentAt,
            LocalDateTime lastDeliveredAt,
            int refillSinceDelivered,
            LocalDateTime slotEndAt
        ) {}

        List<Mut> mutAgents = new ArrayList<>();
        for (PlanningAgentSnapshot a : input.agents()) {
            mutAgents.add(
                new Mut(
                    a.riderId(),
                    a.latitude(),
                    a.longitude(),
                    a.gpsLatitude(),
                    a.gpsLongitude(),
                    a.activeOrderCount(),
                    a.gpsFreshForDynamicRefill(),
                    a.lastAssignmentAt(),
                    a.lastDeliveredAt(),
                    a.refillAssignmentsSinceLastDelivered(),
                    a.slotEndAt()
                )
            );
        }

        Map<Long, List<PlanningActiveLeg>> plans = new HashMap<>(input.activePlansByRiderId());

        List<PlanningProposal> proposals = new ArrayList<>();
        int routingCalls = 0;

        for (PlanningShipmentSnapshot shipment : batch) {
            if (input.enforceRoutingBudget()
                && estimator.countsTowardRoutingBudget()
                && routingCalls >= input.maxRoutingCalls()) {
                log.info("planning_routing_budget_exhausted calls={}", routingCalls);
                break;
            }

            int bestIdx = -1;
            double bestScore = Double.POSITIVE_INFINITY;
            String bestRejectReason = null;

            for (int i = 0; i < mutAgents.size(); i++) {
                Mut agent = mutAgents.get(i);
                if (agent.active >= input.maxActiveOrdersPerRider()) {
                    continue;
                }

                if (input.enforceRoutingBudget()
                    && estimator.countsTowardRoutingBudget()
                    && routingCalls >= input.maxRoutingCalls()) {
                    break;
                }

                PlanningAgentSnapshot agentSnap = new PlanningAgentSnapshot(
                    agent.riderId,
                    agent.lat,
                    agent.lon,
                    agent.gpsLat,
                    agent.gpsLon,
                    agent.active,
                    agent.gpsFresh,
                    agent.lastAssignmentAt,
                    agent.lastDeliveredAt,
                    agent.refillSinceDelivered,
                    agent.slotEndAt
                );

                if (agent.active > 0) {
                    Optional<String> refillReject = refillGateEvaluator.evaluateRefill(
                        policies,
                        agentSnap,
                        shipment,
                        plans.getOrDefault(agent.riderId, List.of()),
                        now
                    );
                    if (refillReject.isPresent()) {
                        if (bestIdx < 0) {
                            bestRejectReason = refillReject.get();
                        }
                        continue;
                    }
                } else {
                    Optional<String> assignReject = refillGateEvaluator.evaluateAssignment(
                        policies,
                        agentSnap,
                        shipment,
                        List.of(),
                        now
                    );
                    if (assignReject.isPresent()) {
                        if (bestIdx < 0) {
                            bestRejectReason = assignReject.get();
                        }
                        continue;
                    }
                }

                Optional<Double> meters = estimator.estimateMeters(
                    agent.lat,
                    agent.lon,
                    shipment.pickupLatitude(),
                    shipment.pickupLongitude()
                );
                if (estimator.countsTowardRoutingBudget()) {
                    routingCalls++;
                }
                if (meters.isEmpty()) {
                    continue;
                }
                double score = meters.get() + (double) input.loadPenaltyMeters() * agent.active;
                if (score < bestScore) {
                    bestScore = score;
                    bestIdx = i;
                    bestRejectReason = null;
                }
            }

            if (bestIdx < 0) {
                log.debug(
                    "planning_no_rider order={} last_reject={}",
                    shipment.orderId(),
                    bestRejectReason
                );
                continue;
            }

            Mut chosen = mutAgents.get(bestIdx);
            proposals.add(new PlanningProposal(shipment.orderId(), chosen.riderId));
            mutAgents.set(
                bestIdx,
                new Mut(
                    chosen.riderId,
                    chosen.lat,
                    chosen.lon,
                    chosen.gpsLat,
                    chosen.gpsLon,
                    chosen.active + 1,
                    chosen.gpsFresh,
                    now,
                    chosen.lastDeliveredAt,
                    chosen.active > 0 ? chosen.refillSinceDelivered + 1 : 0,
                    chosen.slotEndAt
                )
            );
        }

        log.info(
            "planning_run proposals={} batch_size={} routing_calls={}",
            proposals.size(),
            batch.size(),
            routingCalls
        );
        List<PlanningProposal> validated = postProcessor.filter(proposals, input);
        PlanningRunStats stats = new PlanningRunStats(
            "local",
            batch.size(),
            proposals.size(),
            validated.size(),
            false,
            false,
            routingCalls,
            0,
            0
        );
        return new PlanningResult(validated, stats);
    }
}
