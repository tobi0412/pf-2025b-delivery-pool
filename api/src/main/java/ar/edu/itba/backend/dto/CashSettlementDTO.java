package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record CashSettlementDTO(
    @JsonProperty("rider_id")
    @NotNull
    Long riderId,
    @JsonProperty("business_id")
    @NotNull
    Long businessId,
    @JsonProperty("amount")
    @NotNull
    BigDecimal amount,
    @JsonProperty("suggested_business_id")
    Long suggestedBusinessId
) {
}
