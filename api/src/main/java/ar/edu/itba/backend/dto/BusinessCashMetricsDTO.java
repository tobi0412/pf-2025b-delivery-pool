package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;

public record BusinessCashMetricsDTO(
    @JsonProperty("business_id") long businessId,
    @JsonProperty("cash_collected") BigDecimal cashCollected,
    @JsonProperty("cash_settled") BigDecimal cashSettled,
    @JsonProperty("net_balance") BigDecimal netBalance,
    @JsonProperty("pending_settlements_count") long pendingSettlementsCount,
    @JsonProperty("has_cash_activity") boolean hasCashActivity
) {}
