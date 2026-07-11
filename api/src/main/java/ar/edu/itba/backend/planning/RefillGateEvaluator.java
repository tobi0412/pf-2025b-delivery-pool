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
 * Validadores conservadores de refill §6.8 (haversine, routing de confirmación, cupos, fin de turno).
 */
@Component
public class RefillGateEvaluator {

    private static final Logger log = LoggerFactory.getLogger(RefillGateEvaluator.class);

    /**
     * Llenado inicial de ronda: todos los activos siguen pendientes de retiro (aún no hay viaje en curso).
     * En ese caso no aplica el refill estricto (frecuencia / desvío sobre corredor de entrega).
     */
    public static boolean isInitialBatchFill(List<PlanningActiveLeg> activeLegs) {
        if (activeLegs == null || activeLegs.isEmpty()) {
            return false;
        }
        for (PlanningActiveLeg leg : activeLegs) {
            if (!leg.pickupPending() || leg.inTravel()) {
                return false;
            }
        }
        return true;
    }

    /**
     * {@code true} si el rider debe evaluarse con refill estricto (ya en ruta / post-retiro).
     * Idle o llenando pickups pendientes usan solo {@link #evaluateAssignment}.
     */
    public static boolean requiresStrictRefill(
        int activeOrderCount,
        int initialActiveOrderCount,
        List<PlanningActiveLeg> activeLegs
    ) {
        if (activeOrderCount < 1) {
            return false;
        }
        // Empezó idle en esta corrida: seguir llenando cupo sin gates de refill.
        if (initialActiveOrderCount < 1) {
            return false;
        }
        // Ya traía pedidos pero todos siguen en retiro: mismo tratamiento (corridas sucesivas).
        return !isInitialBatchFill(activeLegs);
    }

    public Optional<String> evaluateAssignment(
        PlanningPoliciesSnapshot policies,
        PlanningAgentSnapshot agent,
        PlanningShipmentSnapshot candidate,
        List<PlanningActiveLeg> activeLegs,
        LocalDateTime now
    ) {
        Optional<String> readyWindow = checkReadyWindow(policies, candidate, now);
        if (readyWindow.isPresent()) {
            return readyWindow;
        }

        if (agent.slotEndAt() != null) {
            LocalDateTime deadline = agent.slotEndAt().plusMinutes(policies.shiftEndSlackMinutes());
            LocalDateTime etaFin = estimateRouteFinishAt(agent, candidate, activeLegs, now, policies);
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
        return evaluateRefill(policies, agent, candidate, activeLegs, now, null, 0, null);
    }

    /**
     * @param estimator opcional; si no es haversine local y {@code refillRoutingConfirmRatio} &gt; 0, confirma Δ en casos límite
     */
    public Optional<String> evaluateRefill(
        PlanningPoliciesSnapshot policies,
        PlanningAgentSnapshot agent,
        PlanningShipmentSnapshot candidate,
        List<PlanningActiveLeg> activeLegs,
        LocalDateTime now,
        TravelCostsEstimator estimator,
        int routingCallsSoFar,
        PlanningOptimizationInput routingBudgetInput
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
            if (leg.inTravel() && !isPickupOnPathToActiveDelivery(agent, candidate, leg)) {
                return Optional.of("in_travel_pickup_invalid");
            }
        }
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
        int maxExtraSeconds = policies.assignInsertMaxExtraSeconds();
        if (oldestAssigned != null && Duration.between(oldestAssigned, now).toMinutes() > policies.assignedSlaSlackMinutes()) {
            maxDetour = Math.max(50, maxDetour / 3);
            maxExtraSeconds = Math.max(30, maxExtraSeconds / 3);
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

        double confirmRatio = policies.refillRoutingConfirmRatio();
        boolean useRoutingConfirm = estimator != null
            && confirmRatio > 0
            && estimator instanceof GeoapifyRoutingTravelCostsEstimator;

        for (int k = 1; k <= nominalPolyline.size(); k++) {
            List<double[]> extended = new ArrayList<>(nominalPolyline.size() + 1);
            for (int i = 0; i < k; i++) {
                extended.add(nominalPolyline.get(i));
            }
            extended.add(new double[] { candLat, candLon });
            if (candidate.destinationLatitude() != null && candidate.destinationLongitude() != null) {
                extended.add(
                    new double[] { candidate.destinationLatitude(), candidate.destinationLongitude() }
                );
            }
            for (int i = k; i < nominalPolyline.size(); i++) {
                extended.add(nominalPolyline.get(i));
            }
            double delta = NominalRouteHaversine.chainDistanceMeters(extended) - base;
            long deltaSeconds = PlanningNominalSpeed.secondsForMeters(delta, now, policies);

            if (useRoutingConfirm && delta > confirmRatio * maxDetour && delta <= maxDetour) {
                Optional<Double> routingDelta = estimateInsertionDeltaRouting(
                    extended,
                    nominalPolyline,
                    estimator,
                    routingCallsSoFar,
                    routingBudgetInput
                );
                if (routingDelta.isPresent()) {
                    delta = routingDelta.get();
                    deltaSeconds = PlanningNominalSpeed.secondsForMeters(delta, now, policies);
                }
            }

            if (delta <= maxDetour
                && deltaSeconds <= maxExtraSeconds
                && perp <= policies.assignInsertMaxPerpendicularMeters()) {
                log.trace(
                    "refill_accept rider={} order={} delta_m={} delta_s={} perp_m={}",
                    agent.riderId(),
                    candidate.orderId(),
                    Math.round(delta),
                    deltaSeconds,
                    Math.round(perp)
                );
                return Optional.empty();
            }
        }

        log.trace(
            "refill_reject rider={} order={} reason=detour_perp_or_time perp_m={}",
            agent.riderId(),
            candidate.orderId(),
            Math.round(perp)
        );
        return Optional.of("detour_perp_or_time");
    }

    private static Optional<String> checkReadyWindow(
        PlanningPoliciesSnapshot policies,
        PlanningShipmentSnapshot candidate,
        LocalDateTime now
    ) {
        if (!policies.assignRequireReadyWindow() || candidate.estimatedReadyTime() == null) {
            return Optional.empty();
        }
        LocalDateTime earliest = candidate.estimatedReadyTime()
            .minusMinutes(policies.assignReadyWindowMinutesBefore());
        if (now.isBefore(earliest)) {
            return Optional.of("ready_window_not_open");
        }
        return Optional.empty();
    }

    private static Optional<Double> estimateInsertionDeltaRouting(
        List<double[]> extended,
        List<double[]> baseNodes,
        TravelCostsEstimator estimator,
        int routingCallsSoFar,
        PlanningOptimizationInput budgetInput
    ) {
        if (budgetInput != null
            && budgetInput.enforceRoutingBudget()
            && estimator.countsTowardRoutingBudget()
            && routingCallsSoFar >= budgetInput.maxRoutingCalls()) {
            return Optional.empty();
        }
        double ext = sumLegsRouting(extended, estimator, routingCallsSoFar, budgetInput);
        double base = sumLegsRouting(baseNodes, estimator, routingCallsSoFar, budgetInput);
        if (ext < 0 || base < 0) {
            return Optional.empty();
        }
        return Optional.of(Math.max(0, ext - base));
    }

    private static double sumLegsRouting(
        List<double[]> nodes,
        TravelCostsEstimator estimator,
        int callsStart,
        PlanningOptimizationInput budgetInput
    ) {
        if (nodes.size() < 2) {
            return 0;
        }
        double total = 0;
        int calls = callsStart;
        for (int i = 1; i < nodes.size(); i++) {
            if (budgetInput != null
                && budgetInput.enforceRoutingBudget()
                && estimator.countsTowardRoutingBudget()
                && calls >= budgetInput.maxRoutingCalls()) {
                return -1;
            }
            double[] a = nodes.get(i - 1);
            double[] b = nodes.get(i);
            Optional<Double> m = estimator.estimateMeters(a[0], a[1], b[0], b[1]);
            if (m.isEmpty()) {
                return -1;
            }
            total += m.get();
            if (estimator.countsTowardRoutingBudget()) {
                calls++;
            }
        }
        return total;
    }

    private static LocalDateTime estimateRouteFinishAt(
        PlanningAgentSnapshot agent,
        PlanningShipmentSnapshot candidate,
        List<PlanningActiveLeg> activeLegs,
        LocalDateTime now,
        PlanningPoliciesSnapshot policies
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
        long seconds = PlanningNominalSpeed.secondsForMeters(meters, now, policies);
        return now.plusSeconds(Math.max(seconds, 0));
    }

    private static boolean isPickupOnPathToActiveDelivery(
        PlanningAgentSnapshot agent,
        PlanningShipmentSnapshot candidate,
        PlanningActiveLeg inTravelLeg
    ) {
        if (inTravelLeg.deliveryLat() == null || inTravelLeg.deliveryLon() == null) {
            return false;
        }
        double direct = ar.edu.itba.backend.util.GeoUtils.distanceMeters(
            agent.gpsLatitude(),
            agent.gpsLongitude(),
            inTravelLeg.deliveryLat(),
            inTravelLeg.deliveryLon()
        );
        double viaPickup = ar.edu.itba.backend.util.GeoUtils.distanceMeters(
            agent.gpsLatitude(),
            agent.gpsLongitude(),
            candidate.pickupLatitude(),
            candidate.pickupLongitude()
        );
        if (candidate.destinationLatitude() != null && candidate.destinationLongitude() != null) {
            viaPickup += ar.edu.itba.backend.util.GeoUtils.distanceMeters(
                candidate.pickupLatitude(),
                candidate.pickupLongitude(),
                candidate.destinationLatitude(),
                candidate.destinationLongitude()
            );
        }
        return viaPickup <= direct + 800;
    }
}
