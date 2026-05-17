package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
public class HaversineTravelCostsEstimator {

    public Optional<Double> estimateMeters(double fromLat, double fromLon, double toLat, double toLon) {
        return Optional.of(GeoUtils.distanceMeters(fromLat, fromLon, toLat, toLon));
    }
}
