package ar.edu.itba.backend.planning;

import java.time.LocalDateTime;

/**
 * Pedido activo congelado §6.8 (pickup y/o entrega) para evaluar refill sobre plan nominal.
 */
public record PlanningActiveLeg(
    boolean pickupPending,
    boolean inTravel,
    double pickupLat,
    double pickupLon,
    Double deliveryLat,
    Double deliveryLon,
    LocalDateTime assignedAt,
    long businessId
) {}
