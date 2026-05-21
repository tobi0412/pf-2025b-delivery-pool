package ar.edu.itba.backend.planning;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;

/**
 * Optimizador §6.9 vía Geoapify Route Planner; fallback a greedy local si falla o sin API key.
 */
@Component
public class GeoapifyRoutePlannerPickupDeliveryOptimizer {

    private static final Logger log = LoggerFactory.getLogger(GeoapifyRoutePlannerPickupDeliveryOptimizer.class);

    private final GeoapifyRoutePlannerClient routePlannerClient;
    private final PlanningBatchRanker batchRanker;
    private final LocalGreedyPickupDeliveryOptimizer localGreedy;
    private final GeoapifyStrictProposalValidator strictValidator;

    public GeoapifyRoutePlannerPickupDeliveryOptimizer(
        GeoapifyRoutePlannerClient routePlannerClient,
        PlanningBatchRanker batchRanker,
        LocalGreedyPickupDeliveryOptimizer localGreedy,
        GeoapifyStrictProposalValidator strictValidator
    ) {
        this.routePlannerClient = routePlannerClient;
        this.batchRanker = batchRanker;
        this.localGreedy = localGreedy;
        this.strictValidator = strictValidator;
    }

    public PlanningResult optimize(PlanningOptimizationInput input, TravelCostsEstimator estimator) {
        if (input.agents().isEmpty() || input.shipments().isEmpty()) {
            return new PlanningResult(List.of());
        }

        LocalDateTime now = input.optimizationClock();
        PlanningPoliciesSnapshot policies = input.policiesSnapshot();

        int batchCap = Math.min(input.maxBatchSize(), policies.plannerBatchMaxGeoapify());
        List<PlanningShipmentSnapshot> batch = batchRanker.buildAssignmentBatch(
            input.shipments().stream().sorted(Comparator.comparing(PlanningShipmentSnapshot::creationDate)).toList(),
            input.agents(),
            policies,
            now,
            batchCap,
            input.fairnessReservedSlots()
        );

        if (!routePlannerClient.isConfigured() || batch.isEmpty()) {
            return withLocalFallback(input, estimator, batch.size(), "geoapify_not_configured_or_empty_batch");
        }

        try {
            var request = new GeoapifyRoutePlannerClient.RoutePlannerRequest(
                input.agents(),
                batch,
                input.activePlansByRiderId(),
                input.maxActiveOrdersPerRider(),
                now,
                policies
            );
            GeoapifyRoutePlannerClient.RoutePlannerAssignments assignments = routePlannerClient.solve(request);
            List<PlanningProposal> raw = assignments.proposals();
            List<PlanningProposal> validated = strictValidator.validateAndFilter(raw, batch, input);

            PlanningRunStats stats = new PlanningRunStats(
                "geoapify",
                batch.size(),
                raw.size(),
                validated.size(),
                true,
                false,
                0,
                0,
                0
            );
            log.info(
                "geoapify_routeplanner pool={} batch={} raw={} validated={}",
                input.poolId(),
                batch.size(),
                raw.size(),
                validated.size()
            );
            return new PlanningResult(validated, stats);
        } catch (Exception ex) {
            log.warn("Geoapify routeplanner falló, fallback greedy local: {}", ex.toString());
            return withLocalFallback(input, estimator, batch.size(), "geoapify_error");
        }
    }

    private PlanningResult withLocalFallback(
        PlanningOptimizationInput input,
        TravelCostsEstimator estimator,
        int batchSize,
        String reason
    ) {
        PlanningResult local = localGreedy.optimize(input, estimator);
        PlanningRunStats stats = new PlanningRunStats(
            "local",
            batchSize > 0 ? batchSize : local.stats().batchSize(),
            local.stats().proposalsBeforeValidation(),
            local.stats().proposalsAfterValidation(),
            false,
            true,
            local.stats().routingCallsUsed(),
            local.stats().pendingWaitP50Minutes(),
            local.stats().pendingWaitP95Minutes()
        );
        log.info("planning_fallback pool={} reason={} proposals={}", input.poolId(), reason, stats.proposalsAfterValidation());
        return new PlanningResult(local.proposals(), stats);
    }
}
