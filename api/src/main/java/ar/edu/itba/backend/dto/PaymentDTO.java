package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.PaymentType;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record PaymentDTO(
    @JsonProperty("id")
    Long id,
    @JsonProperty("rider_id")
    Long riderId,
    @JsonProperty("business_id")
    Long businessId,
    @JsonProperty("order_id")
    Long orderId,
    @JsonProperty("type")
    PaymentType type,
    @JsonProperty("amount")
    BigDecimal amount,
    @JsonProperty("status")
    PaymentStatus status,
    @JsonProperty("created_at")
    LocalDateTime createdAt
) {
}
