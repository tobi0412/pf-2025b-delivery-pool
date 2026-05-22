package ar.edu.itba.backend.planning;

import java.time.LocalDateTime;

/**
 * @param latitude/longitude Punto de partida para scoring greedy (GPS reciente o destino del pedido activo).
 * @param gpsLatitude/gpsLongitude Último GPS reciente del rider; ancla del plan nominal en refill §6.8.
 */
public record PlanningAgentSnapshot(
    long riderId,
    double latitude,
    double longitude,
    double gpsLatitude,
    double gpsLongitude,
    int activeOrderCount,
    boolean gpsFreshForDynamicRefill,
    LocalDateTime lastAssignmentAt,
    LocalDateTime lastDeliveredAt,
    int refillAssignmentsSinceLastDelivered,
    LocalDateTime slotEndAt,
    java.math.BigDecimal currentCashAmount,
    java.math.BigDecimal cashLimit,
    Long settlementDueBusinessId
) {}
