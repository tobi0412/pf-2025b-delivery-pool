package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.util.CashDefaults;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Optional;

/**
 * Pre-filtro de parejas rider–pedido antes del matching (efectivo, radio, geocerca §13.3).
 */
@Component
public class PlanningPairEligibilityChecker {

    private final CashSettlementProperties cashSettlementProperties;

    public PlanningPairEligibilityChecker(CashSettlementProperties cashSettlementProperties) {
        this.cashSettlementProperties = cashSettlementProperties;
    }

    public Optional<String> rejectReason(
        PlanningAgentSnapshot agent,
        PlanningShipmentSnapshot shipment,
        PlanningPoolContext pool
    ) {
        Optional<String> cashReason = cashRejectReason(agent, shipment);
        if (cashReason.isPresent()) {
            return cashReason;
        }
        if (pool != null && pool.operationRadiusMeters() != null && pool.operationRadiusMeters() > 0) {
            double d = ar.edu.itba.backend.util.GeoUtils.distanceMeters(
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

    Optional<String> cashRejectReason(PlanningAgentSnapshot agent, PlanningShipmentSnapshot shipment) {
        if (shipment.paymentMethod() == null || !"CASH".equalsIgnoreCase(shipment.paymentMethod().trim())) {
            return Optional.empty();
        }
        BigDecimal amount = shipment.amount() != null ? shipment.amount() : BigDecimal.ZERO;
        BigDecimal current = agent.currentCashAmount() != null ? agent.currentCashAmount() : BigDecimal.ZERO;
        BigDecimal limit = CashDefaults.effectiveRiderCashLimit(agent.cashLimit());

        if (cashSettlementProperties.isGraceEnabled() && agent.settlementDueBusinessId() != null) {
            if (agent.settlementDueBusinessId().equals(shipment.businessId())) {
                return Optional.empty();
            }
            if (current.compareTo(limit) >= 0) {
                return Optional.of("settlement_due_wrong_pickup");
            }
        }

        if (current.add(amount).compareTo(limit) > 0) {
            return Optional.of("cash_limit");
        }
        return Optional.empty();
    }

    private static boolean insideDisk(double lat, double lon, double centerLat, double centerLon, int radiusMeters) {
        return ar.edu.itba.backend.util.GeoUtils.distanceMeters(lat, lon, centerLat, centerLon) <= radiusMeters;
    }
}
