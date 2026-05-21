package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Optional;

/**
 * Pre-filtro de parejas rider–pedido antes del matching (efectivo, radio, geocerca §13.3).
 */
@Component
public class PlanningPairEligibilityChecker {

    public Optional<String> rejectReason(
        PlanningAgentSnapshot agent,
        PlanningShipmentSnapshot shipment,
        PlanningPoolContext pool
    ) {
        if (isCashOverLimit(agent, shipment)) {
            return Optional.of("cash_limit");
        }
        if (pool != null && pool.operationRadiusMeters() != null && pool.operationRadiusMeters() > 0) {
            double d = GeoUtils.distanceMeters(
                shipment.pickupLatitude(),
                shipment.pickupLongitude(),
                agent.gpsLatitude(),
                agent.gpsLongitude()
            );
            if (d > pool.operationRadiusMeters()) {
                return Optional.of("operation_radius");
            }
        }
        if (pool != null && pool.hasGeofence()) {
            if (!insideDisk(
                shipment.pickupLatitude(),
                shipment.pickupLongitude(),
                pool.centerLatitude(),
                pool.centerLongitude(),
                pool.operationRadiusMeters()
            )) {
                return Optional.of("geofence_pickup");
            }
            if (shipment.destinationLatitude() != null && shipment.destinationLongitude() != null
                && !insideDisk(
                    shipment.destinationLatitude(),
                    shipment.destinationLongitude(),
                    pool.centerLatitude(),
                    pool.centerLongitude(),
                    pool.operationRadiusMeters()
                )) {
                return Optional.of("geofence_destination");
            }
        }
        return Optional.empty();
    }

    private static boolean isCashOverLimit(PlanningAgentSnapshot agent, PlanningShipmentSnapshot shipment) {
        if (shipment.paymentMethod() == null || !"CASH".equalsIgnoreCase(shipment.paymentMethod().trim())) {
            return false;
        }
        BigDecimal amount = shipment.amount() != null ? shipment.amount() : BigDecimal.ZERO;
        BigDecimal current = agent.currentCashAmount() != null ? agent.currentCashAmount() : BigDecimal.ZERO;
        BigDecimal limit = agent.cashLimit() != null ? agent.cashLimit() : new BigDecimal("500000");
        return current.add(amount).compareTo(limit) > 0;
    }

    private static boolean insideDisk(double lat, double lon, double centerLat, double centerLon, int radiusMeters) {
        return GeoUtils.distanceMeters(lat, lon, centerLat, centerLon) <= radiusMeters;
    }
}
