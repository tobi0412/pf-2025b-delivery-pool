package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.SettlementSuggestionReason;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;

public record SettlementSuggestionDTO(
    @JsonProperty("suggested_business_id")
    Long suggestedBusinessId,
    @JsonProperty("suggested_business_name")
    String suggestedBusinessName,
    @JsonProperty("reason")
    SettlementSuggestionReason reason,
    @JsonProperty("message")
    String message,
    @JsonProperty("active_order_id")
    Long activeOrderId,
    @JsonProperty("amount_suggested")
    BigDecimal amountSuggested
) {
}
