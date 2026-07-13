package ar.edu.itba.backend.planning.sim;

import ar.edu.itba.backend.planning.PlanningPoliciesSnapshot;
import ar.edu.itba.backend.planning.TravelCostsEstimator;
import ar.edu.itba.backend.util.GeoUtils;

import java.time.LocalDateTime;
import java.util.Optional;

final class SimPlanningFixtures {

    static final LocalDateTime BASE_TIME = LocalDateTime.of(2026, 6, 14, 12, 0);

    private SimPlanningFixtures() {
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
}
