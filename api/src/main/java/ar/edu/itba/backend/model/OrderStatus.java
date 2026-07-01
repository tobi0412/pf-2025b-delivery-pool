package ar.edu.itba.backend.model;

public enum OrderStatus {
    /** Creado; el local aún no lo marcó listo para retiro. */
    PENDING,
    /** Listo para asignar (manual o al vencer estimated_ready_time). */
    READY,
    ASSIGNED,
    IN_TRAVEL,
    DELIVERED,
    CANCELLED,
    /** Devolución física al comercio pendiente (post-incidencia con retiro). */
    RETURNING,
    /** Ventana para que el comercio corrija dirección (WRONG_ADDRESS). */
    AWAITING_ADDRESS_FIX,
    /** Ventana para que el comercio confirme reemplazo (ORDER_DAMAGED en pickup). */
    AWAITING_MERCHANT_REMEDIATION,
    /** El rider reportó comercio cerrado; el local confirma si está abierto o cerrado. */
    AWAITING_MERCHANT_CLOSED_CONFIRM
}
