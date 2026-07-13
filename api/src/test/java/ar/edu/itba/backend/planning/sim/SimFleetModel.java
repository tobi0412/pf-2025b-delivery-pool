package ar.edu.itba.backend.planning.sim;

public enum SimFleetModel {
    /** Flota compartida: R riders sirven a todos los comercios. */
    POOL,
    /** Un rider dedicado por comercio (R = B). */
    DEDICATED
}
