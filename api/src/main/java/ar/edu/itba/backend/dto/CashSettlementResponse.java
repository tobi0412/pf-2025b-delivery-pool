package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.PaymentStatus;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record CashSettlementResponse(
    @JsonProperty("id") Long id,
    @JsonProperty("rider_id") Long riderId,
    @JsonProperty("rider_name") String riderName,
    @JsonProperty("rider_phone") String riderPhone,
    @JsonProperty("business_id") Long businessId,
    @JsonProperty("business_name") String businessName,
    @JsonProperty("business_phone") String businessPhone,
    @JsonProperty("amount") BigDecimal amount,
    @JsonProperty("status") PaymentStatus status,
    @JsonProperty("created_at") LocalDateTime createdAt,
    @JsonProperty("confirmed_at") LocalDateTime confirmedAt,
    @JsonProperty("rejected_at") LocalDateTime rejectedAt,
    @JsonProperty("rejection_reason") String rejectionReason,
    @JsonProperty("suggested_business_id") Long suggestedBusinessId
) {
}
