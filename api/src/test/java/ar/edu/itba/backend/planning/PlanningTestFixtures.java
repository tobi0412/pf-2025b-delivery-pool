package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.util.GeoUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Datos sintéticos reutilizables para tests de planificación.
 */
final class PlanningTestFixtures {

    static final LocalDateTime BASE_TIME = LocalDateTime.of(2026, 5, 15, 12, 0, 0);

    private PlanningTestFixtures() {
    }

    static PlanningPoliciesSnapshot defaultPolicies() {
        return new PlanningPoliciesSnapshot(
            1.0,
            0.001,
            0.0001,
            2.0,
            5,
            0.85,
            45,
            0.5,
            10,
            8,
            false,
            600,
            180,
            300,
            45,
            2,
            25,
            15,
            15,
            false,
            0.01,
            8,
            5,
            1500,
            6.0,
            9.0,
            11,
            15,
            18,
            0.85
        );
    }

    static PlanningAgentSnapshot agent(
        long riderId,
        double lat,
        double lon,
        int activeOrders,
        boolean gpsFresh
    ) {
        return new PlanningAgentSnapshot(
            riderId,
            lat,
            lon,
            lat,
            lon,
            activeOrders,
            gpsFresh,
            activeOrders > 0 ? BASE_TIME.minusMinutes(10) : null,
            BASE_TIME.minusHours(2),
            activeOrders,
            null,
            BigDecimal.ZERO,
            new BigDecimal("500000"),
            null
        );
    }

    static PlanningShipmentSnapshot shipment(
        long orderId,
        long businessId,
        double pickupLat,
        double pickupLon,
        int ageMinutes,
        Double destLat,
        Double destLon
    ) {
        return new PlanningShipmentSnapshot(
            orderId,
            businessId,
            pickupLat,
            pickupLon,
            BASE_TIME.minusMinutes(ageMinutes),
            null,
            destLat,
            destLon,
            BigDecimal.valueOf(1000 + orderId),
            null
        );
    }

    static PlanningShipmentSnapshot shipmentNear(
        long orderId,
        long businessId,
        double pickupLat,
        double pickupLon,
        int ageMinutes
    ) {
        return shipment(orderId, businessId, pickupLat, pickupLon, ageMinutes, pickupLat + 0.01, pickupLon + 0.01);
    }

    static PlanningOptimizationInput input(
        List<PlanningAgentSnapshot> agents,
        List<PlanningShipmentSnapshot> shipments,
        int maxBatchSize,
        int maxActivePerRider,
        Map<Long, List<PlanningActiveLeg>> activePlans
    ) {
        return new PlanningOptimizationInput(
            agents,
            shipments,
            maxBatchSize,
            10_000,
            maxActivePerRider,
            2000,
            3,
            false,
            activePlans != null ? activePlans : Map.of(),
            BASE_TIME,
            defaultPolicies(),
            1L,
            null
        );
    }

    static List<PlanningAgentSnapshot> ridersOnGrid(int count, double baseLat, double baseLon, double stepDeg) {
        List<PlanningAgentSnapshot> list = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            double lat = baseLat + (i % 10) * stepDeg;
            double lon = baseLon + (i / 10) * stepDeg;
            list.add(agent(i + 1L, lat, lon, 0, true));
        }
        return list;
    }

    static List<PlanningShipmentSnapshot> shipmentsGrid(int count, double baseLat, double baseLon, double stepDeg) {
        List<PlanningShipmentSnapshot> list = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            double lat = baseLat + (i % 20) * stepDeg;
            double lon = baseLon + (i / 20) * stepDeg;
            list.add(shipmentNear(i + 1L, 100 + (i % 5), lat, lon, i % 120));
        }
        return list;
    }

    static PlanningActiveLeg assignedLeg(double pickupLat, double pickupLon, double destLat, double destLon) {
        return new PlanningActiveLeg(
            true,
            false,
            pickupLat,
            pickupLon,
            destLat,
            destLon,
            BASE_TIME.minusMinutes(30),
            1L
        );
    }

    static TravelCostsEstimator haversineEstimator() {
        return new TravelCostsEstimator() {
            @Override
            public Optional<Double> estimateMeters(double fromLat, double fromLon, double toLat, double toLon) {
                return Optional.of(GeoUtils.distanceMeters(fromLat, fromLon, toLat, toLon));
            }

            @Override
            public boolean countsTowardRoutingBudget() {
                return false;
            }
        };
    }

    static Map<Long, Long> proposalsPerRider(List<PlanningProposal> proposals) {
        Map<Long, Long> counts = new HashMap<>();
        for (PlanningProposal p : proposals) {
            counts.merge(p.riderId(), 1L, Long::sum);
        }
        return counts;
    }
}
