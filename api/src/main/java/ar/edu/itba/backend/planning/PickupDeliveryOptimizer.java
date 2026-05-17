package ar.edu.itba.backend.planning;

/**
 * Puerto §7.1: optimización pickup→delivery sobre entrada normalizada del dominio.
 */
public interface PickupDeliveryOptimizer {

    PlanningResult optimize(PlanningOptimizationInput input, TravelCostsEstimator estimator);
}
