package ar.edu.itba.backend.planning;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Optimizador local: batch rankeado + emparejamiento por costo mínimo (húngaro) en rondas + simulación de estado.
 */
@Component
public class LocalBatchMatchingOptimizer {

    private static final Logger log = LoggerFactory.getLogger(LocalBatchMatchingOptimizer.class);

    public record AgentMut(
        long riderId,
        double lat,
        double lon,
        double gpsLat,
        double gpsLon,
        int active,
        /** Active orders al inicio de la corrida (antes de asignaciones simuladas). */
        int initialActive,
        boolean gpsFresh,
        LocalDateTime lastAssignmentAt,
        LocalDateTime lastDeliveredAt,
        int refillSinceDelivered,
        LocalDateTime slotEndAt,
        java.math.BigDecimal currentCashAmount,
        java.math.BigDecimal cashLimit,
        Long settlementDueBusinessId
    ) {}

    private final PlanningBatchRanker batchRanker;
    private final RefillGateEvaluator refillGateEvaluator;
    private final PlanningProposalPostProcessor postProcessor;
    private final PlanningReducedCostMatrix costMatrixBuilder;
    private final PlanningGeoClusterer geoClusterer;
    private final PlanningMetricsService metricsService;

    public LocalBatchMatchingOptimizer(
        PlanningBatchRanker batchRanker,
        RefillGateEvaluator refillGateEvaluator,
        PlanningProposalPostProcessor postProcessor,
        PlanningReducedCostMatrix costMatrixBuilder,
        PlanningGeoClusterer geoClusterer,
        PlanningMetricsService metricsService
    ) {
        this.batchRanker = batchRanker;
        this.refillGateEvaluator = refillGateEvaluator;
        this.postProcessor = postProcessor;
        this.costMatrixBuilder = costMatrixBuilder;
        this.geoClusterer = geoClusterer;
        this.metricsService = metricsService;
    }

    public PlanningResult optimize(PlanningOptimizationInput input, TravelCostsEstimator estimator) {
        if (input.agents().isEmpty() || input.shipments().isEmpty()) {
            return new PlanningResult(List.of());
        }

        LocalDateTime now = input.optimizationClock();
        PlanningPoliciesSnapshot policies = input.policiesSnapshot();
        metricsService.beginMatrixTracking();

        List<PlanningShipmentSnapshot> pendingOldest = input.shipments().stream()
            .sorted(java.util.Comparator.comparing(PlanningShipmentSnapshot::creationDate))
            .toList();

        String clusterCell = null;
        List<PlanningShipmentSnapshot> forBatch = pendingOldest;
        if (policies.clusterEnabled() && pendingOldest.size() > input.maxBatchSize()) {
            var pick = geoClusterer.pickPrimaryCluster(
                pendingOldest,
                input.agents(),
                policies.clusterCellDegrees()
            );
            clusterCell = pick.cellKey();
            if (clusterCell != null) {
                forBatch = geoClusterer.filterToCluster(pendingOldest, clusterCell, policies.clusterCellDegrees());
            }
        }

        List<PlanningShipmentSnapshot> batch = batchRanker.buildAssignmentBatch(
            forBatch,
            input.agents(),
            policies,
            now,
            input.maxBatchSize(),
            input.fairnessReservedSlots()
        );

        List<AgentMut> mutAgents = new ArrayList<>();
        for (PlanningAgentSnapshot a : input.agents()) {
            mutAgents.add(
                new AgentMut(
                    a.riderId(),
                    a.latitude(),
                    a.longitude(),
                    a.gpsLatitude(),
                    a.gpsLongitude(),
                    a.activeOrderCount(),
                    a.activeOrderCount(),
                    a.gpsFreshForDynamicRefill(),
                    a.lastAssignmentAt(),
                    a.lastDeliveredAt(),
                    a.refillAssignmentsSinceLastDelivered(),
                    a.slotEndAt(),
                    a.currentCashAmount(),
                    a.cashLimit(),
                    a.settlementDueBusinessId()
                )
            );
        }

        Map<Long, List<PlanningActiveLeg>> mutPlans = new HashMap<>();
        for (var e : input.activePlansByRiderId().entrySet()) {
            mutPlans.put(e.getKey(), new ArrayList<>(e.getValue()));
        }

        List<PlanningProposal> proposals = new ArrayList<>();
        int routingCalls = 0;

        List<PlanningShipmentSnapshot> unassigned = new ArrayList<>(batch);
        int round = 0;

        while (!unassigned.isEmpty()) {
            boolean anyAtCapacity = mutAgents.stream()
                .allMatch(a -> a.active() >= input.maxActiveOrdersPerRider());
            if (anyAtCapacity) {
                break;
            }
            if (input.enforceRoutingBudget()
                && estimator.countsTowardRoutingBudget()
                && routingCalls >= input.maxRoutingCalls()) {
                log.info("planning_routing_budget_exhausted calls={} round={}", routingCalls, round);
                break;
            }

            PlanningReducedCostMatrix.BuildResult built = costMatrixBuilder.build(
                mutAgents,
                unassigned,
                input,
                estimator,
                policies,
                now,
                refillGateEvaluator,
                mutPlans,
                routingCalls
            );
            routingCalls += built.routingCallsUsed();

            int[] assignment = BatchMinCostMatcher.matchMinCost(
                built.costMatrix(),
                mutAgents.size(),
                unassigned.size()
            );

            boolean assignedAny = false;
            Set<Integer> removedCols = new HashSet<>();

            for (int riderIdx = 0; riderIdx < assignment.length; riderIdx++) {
                int col = assignment[riderIdx];
                if (col < 0 || col >= unassigned.size() || removedCols.contains(col)) {
                    continue;
                }
                AgentMut chosen = mutAgents.get(riderIdx);
                if (chosen.active() >= input.maxActiveOrdersPerRider()) {
                    continue;
                }

                PlanningShipmentSnapshot shipment = unassigned.get(col);
                proposals.add(new PlanningProposal(shipment.orderId(), chosen.riderId()));
                assignedAny = true;
                removedCols.add(col);

                double[] after = PlanningAssignmentCost.nominalPositionAfterAssign(shipment);
                mutAgents.set(
                    riderIdx,
                    new AgentMut(
                        chosen.riderId(),
                        after[0],
                        after[1],
                        chosen.gpsLat(),
                        chosen.gpsLon(),
                        chosen.active() + 1,
                        chosen.initialActive(),
                        chosen.gpsFresh(),
                        now,
                        chosen.lastDeliveredAt(),
                        chosen.initialActive() > 0 ? chosen.refillSinceDelivered() + 1 : chosen.refillSinceDelivered(),
                        chosen.slotEndAt(),
                        chosen.currentCashAmount(),
                        chosen.cashLimit(),
                        chosen.settlementDueBusinessId()
                    )
                );
                mutPlans.computeIfAbsent(chosen.riderId(), k -> new ArrayList<>())
                    .add(PlanningAssignmentCost.toSimulatedLeg(shipment, now));
            }

            if (!assignedAny) {
                break;
            }

            List<PlanningShipmentSnapshot> next = new ArrayList<>();
            for (int j = 0; j < unassigned.size(); j++) {
                if (!removedCols.contains(j)) {
                    next.add(unassigned.get(j));
                }
            }
            unassigned = next;
            round++;
        }

        log.info(
            "planning_run matcher=hungarian proposals={} batch_size={} rounds={} routing_calls={} cluster={}",
            proposals.size(),
            batch.size(),
            round,
            routingCalls,
            clusterCell
        );

        List<PlanningProposal> validated = postProcessor.filter(proposals, input);
        PlanningRunStats stats = new PlanningRunStats(
            "local-matching",
            batch.size(),
            proposals.size(),
            validated.size(),
            false,
            false,
            routingCalls,
            0,
            0
        );
        return new PlanningResult(validated, stats, clusterCell);
    }

    static PlanningAgentSnapshot toSnapshot(AgentMut agent) {
        return new PlanningAgentSnapshot(
            agent.riderId(),
            agent.lat(),
            agent.lon(),
            agent.gpsLat(),
            agent.gpsLon(),
            agent.active(),
            agent.gpsFresh(),
            agent.lastAssignmentAt(),
            agent.lastDeliveredAt(),
            agent.refillSinceDelivered(),
            agent.slotEndAt(),
            agent.currentCashAmount(),
            agent.cashLimit(),
            agent.settlementDueBusinessId()
        );
    }
}
