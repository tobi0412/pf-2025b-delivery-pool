package ar.edu.itba.backend.planning;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Estimador fijo para tests §7.1 (sin red).
 */
public final class FixedMatrixTravelCostsEstimator implements TravelCostsEstimator {

    private final Map<String, Double> meters;

    public FixedMatrixTravelCostsEstimator(Map<String, Double> meters) {
        this.meters = new HashMap<>(meters);
    }

    public static String key(double fromLat, double fromLon, double toLat, double toLon) {
        return fromLat + "," + fromLon + "->" + toLat + "," + toLon;
    }

    @Override
    public Optional<Double> estimateMeters(double fromLat, double fromLon, double toLat, double toLon) {
        return Optional.ofNullable(meters.get(key(fromLat, fromLon, toLat, toLon)));
    }

    @Override
    public boolean countsTowardRoutingBudget() {
        return false;
    }
}
