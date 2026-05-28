package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;

public record LiquidationSummaryDTO(
    @JsonProperty("liquidation_id") Long liquidationId,
    @JsonProperty("pool_id") Long poolId,
    @JsonProperty("orders_delivered_count") long ordersDeliveredCount,
    @JsonProperty("cash_collected_total") BigDecimal cashCollectedTotal,
    @JsonProperty("cash_settled_total") BigDecimal cashSettledTotal
) {
}
