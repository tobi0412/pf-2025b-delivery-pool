package ar.edu.itba.backend.planning;

import java.time.LocalDateTime;
import java.util.Optional;

/**
 * Costo marginal de asignar un pedido desde una posición nominal (pickup + entrega si hay destino).
 */
public final class PlanningAssignmentCost {

    private PlanningAssignmentCost() {
    }

    public record CostEstimate(double totalMeters, int routingCallsUsed) {}

    /**
     * Distancia nominal: posición actual → comercio → cliente (si hay coordenadas de destino).
     */
    public static Optional<CostEstimate> estimateShipmentMeters(
        TravelCostsEstimator estimator,
        double fromLat,
        double fromLon,
        PlanningShipmentSnapshot shipment,
        int routingCallsSoFar,
        int maxRoutingCalls,
        boolean enforceRoutingBudget
    ) {
        Optional<Double> toPickup = estimateLeg(
            estimator,
            fromLat,
            fromLon,
            shipment.pickupLatitude(),
            shipment.pickupLongitude(),
            routingCallsSoFar,
            maxRoutingCalls,
            enforceRoutingBudget
        );
        if (toPickup.isEmpty()) {
            return Optional.empty();
        }
        int calls = estimator.countsTowardRoutingBudget() ? 1 : 0;
        double total = toPickup.get();

        if (shipment.destinationLatitude() != null && shipment.destinationLongitude() != null) {
            Optional<Double> pickupToDelivery = estimateLeg(
                estimator,
                shipment.pickupLatitude(),
                shipment.pickupLongitude(),
                shipment.destinationLatitude(),
                shipment.destinationLongitude(),
                routingCallsSoFar + calls,
                maxRoutingCalls,
                enforceRoutingBudget
            );
            if (pickupToDelivery.isEmpty()) {
                return Optional.empty();
            }
            if (estimator.countsTowardRoutingBudget()) {
                calls++;
            }
            total += pickupToDelivery.get();
        }

        return Optional.of(new CostEstimate(total, calls));
    }

    private static Optional<Double> estimateLeg(
        TravelCostsEstimator estimator,
        double fromLat,
        double fromLon,
        double toLat,
        double toLon,
        int routingCallsSoFar,
        int maxRoutingCalls,
        boolean enforceRoutingBudget
    ) {
        if (enforceRoutingBudget
            && estimator.countsTowardRoutingBudget()
            && routingCallsSoFar >= maxRoutingCalls) {
            return Optional.empty();
        }
        return estimator.estimateMeters(fromLat, fromLon, toLat, toLon);
    }

    /** Posición nominal tras completar el pedido asignado en la simulación del batch. */
    public static double[] nominalPositionAfterAssign(PlanningShipmentSnapshot shipment) {
        if (shipment.destinationLatitude() != null && shipment.destinationLongitude() != null) {
            return new double[] { shipment.destinationLatitude(), shipment.destinationLongitude() };
        }
        return new double[] { shipment.pickupLatitude(), shipment.pickupLongitude() };
    }

    public static PlanningActiveLeg toSimulatedLeg(PlanningShipmentSnapshot shipment, LocalDateTime assignedAt) {
        return new PlanningActiveLeg(
            true,
            false,
            shipment.pickupLatitude(),
            shipment.pickupLongitude(),
            shipment.destinationLatitude(),
            shipment.destinationLongitude(),
            assignedAt,
            shipment.businessId()
        );
    }
}
