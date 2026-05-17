package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.planning.config.PlanningProperties;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Selecciona Geoapify u Haversine según {@link PlanningProperties#getPlanningTravelCostProvider()}.
 */
@Component
public class SelectableTravelCostsEstimator implements TravelCostsEstimator {

    private final PlanningProperties props;
    private final GeoapifyRoutingTravelCostsEstimator geoapify;
    private final HaversineTravelCostsEstimator haversine;

    public SelectableTravelCostsEstimator(
        PlanningProperties props,
        GeoapifyRoutingTravelCostsEstimator geoapify,
        HaversineTravelCostsEstimator haversine
    ) {
        this.props = props;
        this.geoapify = geoapify;
        this.haversine = haversine;
    }

    @Override
    public Optional<Double> estimateMeters(double fromLat, double fromLon, double toLat, double toLon) {
        if ("geoapify".equalsIgnoreCase(props.getPlanningTravelCostProvider()) && geoapify.isConfigured()) {
            Optional<Double> routed = geoapify.estimateMeters(fromLat, fromLon, toLat, toLon);
            if (routed.isPresent()) {
                return routed;
            }
        }
        return haversine.estimateMeters(fromLat, fromLon, toLat, toLon);
    }

    @Override
    public boolean countsTowardRoutingBudget() {
        return "geoapify".equalsIgnoreCase(props.getPlanningTravelCostProvider())
            && geoapify.isConfigured();
    }
}
