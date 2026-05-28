package ar.edu.itba.backend.planning;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Validación post-optimizador §6.8–6.9: refill, cupo por rider, deduplicación.
 */
@Component
public class PlanningProposalPostProcessor {

    private static final Logger log = LoggerFactory.getLogger(PlanningProposalPostProcessor.class);

    private final RefillGateEvaluator refillGateEvaluator;
    private final PlanningBenchTraceCollector benchTraceCollector;

    /** Tests unitarios (mismo paquete). */
    PlanningProposalPostProcessor(RefillGateEvaluator refillGateEvaluator) {
        this(refillGateEvaluator, PlanningBenchTraceCollector.noop());
    }

    @Autowired
    public PlanningProposalPostProcessor(
        RefillGateEvaluator refillGateEvaluator,
        PlanningBenchTraceCollector benchTraceCollector
    ) {
        this.refillGateEvaluator = refillGateEvaluator;
        this.benchTraceCollector = benchTraceCollector;
    }

    public List<PlanningProposal> filter(List<PlanningProposal> raw, PlanningOptimizationInput input) {
        if (raw.isEmpty()) {
            return List.of();
        }

        Map<Long, PlanningAgentSnapshot> agentById = input.agents().stream()
            .collect(Collectors.toMap(PlanningAgentSnapshot::riderId, a -> a, (a, b) -> a));

        Map<Long, PlanningShipmentSnapshot> shipmentById = input.shipments().stream()
            .collect(Collectors.toMap(PlanningShipmentSnapshot::orderId, s -> s, (a, b) -> a));

        Map<Long, Integer> slotsLeft = new HashMap<>();
        for (PlanningAgentSnapshot a : input.agents()) {
            int left = input.maxActiveOrdersPerRider() - a.activeOrderCount();
            if (left > 0) {
                slotsLeft.put(a.riderId(), left);
            }
        }

        LocalDateTime now = input.optimizationClock();
        PlanningPoliciesSnapshot policies = input.policiesSnapshot();
        Set<Long> assignedOrders = new java.util.HashSet<>();
        List<PlanningProposal> accepted = new ArrayList<>();

        for (PlanningProposal p : raw) {
            if (!assignedOrders.add(p.orderId())) {
                continue;
            }
            PlanningAgentSnapshot agent = agentById.get(p.riderId());
            PlanningShipmentSnapshot shipment = shipmentById.get(p.orderId());
            if (agent == null || shipment == null) {
                continue;
            }
            Integer left = slotsLeft.get(p.riderId());
            if (left == null || left <= 0) {
                log.debug("planning_reject order={} rider={} reason=rider_at_capacity", p.orderId(), p.riderId());
                benchTraceCollector.recordReject(p.orderId(), p.riderId(), "rider_at_capacity");
                continue;
            }

            if (agent.activeOrderCount() > 0) {
                Optional<String> refillReject = refillGateEvaluator.evaluateRefill(
                    policies,
                    agent,
                    shipment,
                    input.activePlansByRiderId().getOrDefault(p.riderId(), List.of()),
                    now
                );
                if (refillReject.isPresent()) {
                    String reason = "refill_" + refillReject.get();
                    log.info(
                        "planning_reject order={} rider={} reason={}",
                        p.orderId(),
                        p.riderId(),
                        reason
                    );
                    benchTraceCollector.recordReject(p.orderId(), p.riderId(), reason);
                    continue;
                }
            } else {
                Optional<String> assignReject = refillGateEvaluator.evaluateAssignment(
                    policies,
                    agent,
                    shipment,
                    List.of(),
                    now
                );
                if (assignReject.isPresent()) {
                    String reason = assignReject.get();
                    log.info(
                        "planning_reject order={} rider={} reason={}",
                        p.orderId(),
                        p.riderId(),
                        reason
                    );
                    benchTraceCollector.recordReject(p.orderId(), p.riderId(), reason);
                    continue;
                }
            }

            accepted.add(p);
            slotsLeft.put(p.riderId(), left - 1);
        }

        return accepted;
    }
}
