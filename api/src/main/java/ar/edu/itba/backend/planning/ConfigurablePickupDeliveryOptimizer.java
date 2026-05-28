package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.planning.config.PlanningProperties;
import org.springframework.stereotype.Component;

/**
 * Enruta al optimizador según {@code PLANNING_OPTIMIZER_PROVIDER} (§7.1).
 */
@Component
public class ConfigurablePickupDeliveryOptimizer implements PickupDeliveryOptimizer {

    private final PlanningProperties props;
    private final LocalGreedyPickupDeliveryOptimizer localGreedy;
    private final GeoapifyRoutePlannerPickupDeliveryOptimizer geoapifyPlanner;
    private final FifoPickupDeliveryOptimizer fifo;

    public ConfigurablePickupDeliveryOptimizer(
        PlanningProperties props,
        LocalGreedyPickupDeliveryOptimizer localGreedy,
        GeoapifyRoutePlannerPickupDeliveryOptimizer geoapifyPlanner,
        FifoPickupDeliveryOptimizer fifo
    ) {
        this.props = props;
        this.localGreedy = localGreedy;
        this.geoapifyPlanner = geoapifyPlanner;
        this.fifo = fifo;
    }

    @Override
    public PlanningResult optimize(PlanningOptimizationInput input, TravelCostsEstimator estimator) {
        String provider = props.getPlanningOptimizerProvider();
        if (provider == null) {
            provider = "local";
        }
        return switch (provider.toLowerCase()) {
            case "geoapify" -> geoapifyPlanner.optimize(input, estimator);
            case "none", "fifo" -> fifo.optimize(input, estimator);
            case "local", "google" -> localGreedy.optimize(input, estimator);
            default -> localGreedy.optimize(input, estimator);
        };
    }
}
