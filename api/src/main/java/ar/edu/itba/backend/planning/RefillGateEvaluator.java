package ar.edu.itba.backend.planning;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Validadores conservadores de refill §6.8 (haversine, cupos, frecuencia, SLA backlog).
 */
@Component
public class RefillGateEvaluator {

    private static final Logger log = LoggerFactory.getLogger(RefillGateEvaluator.class);

    /** ~29 km/h urbano para ETA nominal de fin de ruta. */
    private static final double NOMINAL_SPEED_METERS_PER_SECOND = 8.0;

    /**
     * Gates comunes a assign inicial y refill: ventana ready y fin de slot (spec 013).
     */
    public Optional<String> evaluateAssignment(
        PlanningPoliciesSnapshot policies,
        PlanningAgentSnapshot agent,
        PlanningShipmentSnapshot candidate,
        List<PlanningActiveLeg> activeLegs,
        LocalDateTime now
    ) {
        if (policies.assignRequireReadyWindow()
            && candidate.estimatedReadyTime() != null
            && candidate.estimatedReadyTime().isAfter(now)) {
            log.info(
                "planning_reject order={} rider={} reason=not_ready_yet ready_at={}",
                candidate.orderId(),
                agent.riderId(),
                candidate.estimatedReadyTime()
            );
            return Optional.of("not_ready_yet");
        }

        if (agent.slotEndAt() != null) {
            LocalDateTime deadline = agent.slotEndAt().plusMinutes(policies.shiftEndSlackMinutes());
            LocalDateTime etaFin = estimateRouteFinishAt(agent, candidate, activeLegs, now);
            if (etaFin.isAfter(deadline)) {
                log.info(
                    "planning_reject order={} rider={} reason=shift_end_exceeded eta_fin={} slot_end={}",
                    candidate.orderId(),
                    agent.riderId(),
                    etaFin,
                    deadline
                );
                return Optional.of("shift_end_exceeded");
            }
        }
        return Optional.empty();
    }

    public Optional<String> evaluateRefill(
        PlanningPoliciesSnapshot policies,
        PlanningAgentSnapshot agent,
        PlanningShipmentSnapshot candidate,
        List<PlanningActiveLeg> activeLegs,
        LocalDateTime now
    ) {
        if (agent.activeOrderCount() < 1) {
            return Optional.empty();
        }
        Optional<String> assignmentReject = evaluateAssignment(policies, agent, candidate, activeLegs, now);
        if (assignmentReject.isPresent()) {
            return assignmentReject;
        }
        if (!agent.gpsFreshForDynamicRefill()) {
            return Optional.of("stale_gps");
        }
        if (agent.refillAssignmentsSinceLastDelivered() >= policies.refillMaxChain()) {
            return Optional.of("refill_max_chain");
        }
        if (agent.lastAssignmentAt() != null) {
            long secsSinceAssign = Duration.between(agent.lastAssignmentAt(), now).getSeconds();
            if (secsSinceAssign >= 0 && secsSinceAssign < policies.refillMinSecondsBetweenAssignments()) {
                return Optional.of("refill_frequency_cap");
            }
        }
        if (activeLegs.size() > 1 && agent.lastDeliveredAt() != null) {
            long minsSinceDeliver = Duration.between(agent.lastDeliveredAt(), now).toMinutes();
            if (minsSinceDeliver >= policies.refillSlaBacklogMinutes()) {
                return Optional.of("sla_backlog_block_refill");
            }
        }

        List<PlanningActiveLeg> legs = activeLegs != null ? activeLegs : List.of();
        for (PlanningActiveLeg leg : legs) {
            if (leg.pickupPending()) {
                if (leg.deliveryLat() == null || leg.deliveryLon() == null) {
                    return Optional.of("incomplete_active_geo");
                }
            } else if (leg.deliveryLat() == null || leg.deliveryLon() == null) {
                return Optional.of("incomplete_active_geo");
            }
        }

        LocalDateTime oldestAssigned = legs.stream()
            .map(PlanningActiveLeg::assignedAt)
            .filter(java.util.Objects::nonNull)
            .min(LocalDateTime::compareTo)
            .orElse(null);

        int maxDetour = policies.assignInsertMaxDetourMeters();
        if (oldestAssigned != null && Duration.between(oldestAssigned, now).toMinutes() > policies.assignedSlaSlackMinutes()) {
            maxDetour = Math.max(50, maxDetour / 3);
        }

        List<double[]> nominalPolyline = NominalRouteHaversine.nominalNodesFromLegs(
            agent.gpsLatitude(),
            agent.gpsLongitude(),
            legs
        );
        if (nominalPolyline.size() < 2) {
            return Optional.of("nominal_route_degenerate");
        }

        double base = NominalRouteHaversine.chainDistanceMeters(nominalPolyline);
        double candLat = candidate.pickupLatitude();
        double candLon = candidate.pickupLongitude();

        double perp = NominalRouteHaversine.minDistancePointToPolylineMeters(candLat, candLon, nominalPolyline);

        for (int k = 1; k <= nominalPolyline.size(); k++) {
            List<double[]> extended = new ArrayList<>(nominalPolyline.size() + 1);
            for (int i = 0; i < k; i++) {
                extended.add(nominalPolyline.get(i));
            }
            extended.add(new double[] { candLat, candLon });
            for (int i = k; i < nominalPolyline.size(); i++) {
                extended.add(nominalPolyline.get(i));
            }
            double delta = NominalRouteHaversine.chainDistanceMeters(extended) - base;
            if (delta <= maxDetour && perp <= policies.assignInsertMaxPerpendicularMeters()) {
                log.trace(
                    "refill_accept rider={} order={} delta_m={} perp_m={}",
                    agent.riderId(),
                    candidate.orderId(),
                    Math.round(delta),
                    Math.round(perp)
                );
                return Optional.empty();
            }
        }

        log.trace(
            "refill_reject rider={} order={} reason=detour_or_perp perp_m={}",
            agent.riderId(),
            candidate.orderId(),
            Math.round(perp)
        );
        return Optional.of("detour_or_perpendicular");
    }

    private static LocalDateTime estimateRouteFinishAt(
        PlanningAgentSnapshot agent,
        PlanningShipmentSnapshot candidate,
        List<PlanningActiveLeg> activeLegs,
        LocalDateTime now
    ) {
        List<double[]> nodes = NominalRouteHaversine.nominalNodesFromLegs(
            agent.gpsLatitude(),
            agent.gpsLongitude(),
            activeLegs != null ? activeLegs : List.of()
        );
        nodes = new ArrayList<>(nodes);
        nodes.add(new double[] { candidate.pickupLatitude(), candidate.pickupLongitude() });
        if (candidate.destinationLatitude() != null && candidate.destinationLongitude() != null) {
            nodes.add(new double[] { candidate.destinationLatitude(), candidate.destinationLongitude() });
        }
        double meters = NominalRouteHaversine.chainDistanceMeters(nodes);
        long seconds = (long) Math.ceil(meters / NOMINAL_SPEED_METERS_PER_SECOND);
        return now.plusSeconds(Math.max(seconds, 0));
    }
}
