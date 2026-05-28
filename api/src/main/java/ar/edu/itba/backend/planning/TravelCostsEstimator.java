package ar.edu.itba.backend.planning;

import java.util.Optional;

/**
 * Puerto §7.1: estimación de costo de desplazamiento entre dos puntos WGS84.
 */
public interface TravelCostsEstimator {

    Optional<Double> estimateMeters(double fromLat, double fromLon, double toLat, double toLon);

    /** Si {@code true}, cada llamada cuenta contra {@code PLANNER_MAX_ROUTING_CALLS}. */
    boolean countsTowardRoutingBudget();
}
