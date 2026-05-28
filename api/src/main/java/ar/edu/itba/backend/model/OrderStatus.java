package ar.edu.itba.backend.model;

public enum OrderStatus {
    /** Creado; el local aún no lo marcó listo para retiro. */
    PENDING,
    /** Listo para asignar (manual o al vencer estimated_ready_time). */
    READY,
    ASSIGNED,
    IN_TRAVEL,
    DELIVERED,
    CANCELLED
}
