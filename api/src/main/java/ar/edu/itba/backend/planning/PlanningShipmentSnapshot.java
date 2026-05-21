package ar.edu.itba.backend.planning;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record PlanningShipmentSnapshot(
    long orderId,
    long businessId,
    double pickupLatitude,
    double pickupLongitude,
    LocalDateTime creationDate,
    LocalDateTime estimatedReadyTime,
    Double destinationLatitude,
    Double destinationLongitude,
    BigDecimal amount,
    String paymentMethod
) {}
