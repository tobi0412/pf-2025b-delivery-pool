package ar.edu.itba.backend.planning;

import org.springframework.stereotype.Component;

/**
 * Alias de compatibilidad: delega en {@link LocalBatchMatchingOptimizer} (emparejamiento por costo mínimo).
 */
@Component
public class LocalGreedyPickupDeliveryOptimizer {

    private final LocalBatchMatchingOptimizer batchMatchingOptimizer;

    public LocalGreedyPickupDeliveryOptimizer(LocalBatchMatchingOptimizer batchMatchingOptimizer) {
        this.batchMatchingOptimizer = batchMatchingOptimizer;
    }

    public PlanningResult optimize(PlanningOptimizationInput input, TravelCostsEstimator estimator) {
        return batchMatchingOptimizer.optimize(input, estimator);
    }
}
