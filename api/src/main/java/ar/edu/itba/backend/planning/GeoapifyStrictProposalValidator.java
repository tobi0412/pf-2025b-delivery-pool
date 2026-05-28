package ar.edu.itba.backend.planning;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Post-validación endurecida de propuestas Geoapify §6.9: batch, cupo, refill y ventana ready.
 */
@Component
public class GeoapifyStrictProposalValidator {

    private static final Logger log = LoggerFactory.getLogger(GeoapifyStrictProposalValidator.class);

    private final PlanningProposalPostProcessor postProcessor;
    private final RefillGateEvaluator refillGateEvaluator;

    public GeoapifyStrictProposalValidator(
        PlanningProposalPostProcessor postProcessor,
        RefillGateEvaluator refillGateEvaluator
    ) {
        this.postProcessor = postProcessor;
        this.refillGateEvaluator = refillGateEvaluator;
    }

    public List<PlanningProposal> validateAndFilter(
        List<PlanningProposal> raw,
        List<PlanningShipmentSnapshot> batch,
        PlanningOptimizationInput input
    ) {
        if (raw.isEmpty()) {
            return List.of();
        }

        Set<Long> batchOrderIds = batch.stream().map(PlanningShipmentSnapshot::orderId).collect(Collectors.toSet());
        Map<Long, PlanningShipmentSnapshot> shipmentById = input.shipments().stream()
            .collect(Collectors.toMap(PlanningShipmentSnapshot::orderId, s -> s, (a, b) -> a));
        Map<Long, PlanningAgentSnapshot> agentById = input.agents().stream()
            .collect(Collectors.toMap(PlanningAgentSnapshot::riderId, a -> a, (a, b) -> a));

        LocalDateTime now = input.optimizationClock();
        PlanningPoliciesSnapshot policies = input.policiesSnapshot();

        List<PlanningProposal> inBatch = new ArrayList<>();
        for (PlanningProposal p : raw) {
            if (!batchOrderIds.contains(p.orderId())) {
                log.info(
                    "geoapify_strict_reject order={} rider={} reason=not_in_batch",
                    p.orderId(),
                    p.riderId()
                );
                continue;
            }
            PlanningShipmentSnapshot shipment = shipmentById.get(p.orderId());
            PlanningAgentSnapshot agent = agentById.get(p.riderId());
            if (shipment == null || agent == null) {
                log.info(
                    "geoapify_strict_reject order={} rider={} reason=unknown_agent_or_shipment",
                    p.orderId(),
                    p.riderId()
                );
                continue;
            }
            List<PlanningActiveLeg> legs = input.activePlansByRiderId().getOrDefault(p.riderId(), List.of());
            Optional<String> reject = agent.activeOrderCount() > 0
                ? refillGateEvaluator.evaluateRefill(policies, agent, shipment, legs, now)
                : refillGateEvaluator.evaluateAssignment(policies, agent, shipment, legs, now);
            if (reject.isPresent()) {
                log.info(
                    "geoapify_strict_reject order={} rider={} reason={}",
                    p.orderId(),
                    p.riderId(),
                    reject.get()
                );
                continue;
            }
            inBatch.add(p);
        }

        return postProcessor.filter(inBatch, input);
    }
}
