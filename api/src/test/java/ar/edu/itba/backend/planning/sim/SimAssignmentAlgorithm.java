package ar.edu.itba.backend.planning.sim;

public enum SimAssignmentAlgorithm {
    /** Min-cost batch matching (DeliveryPool producción). */
    LOCAL,
    /** Antigüedad + menor carga. */
    FIFO,
    /** Score ranker + menor carga (sin húngaro). */
    SCORE_FIFO,
    /** Más cercano al comercio. */
    NEAREST,
    /** Rotación cíclica. */
    ROUND_ROBIN,
    /** Asignación aleatoria (cota inferior). */
    RANDOM
}
