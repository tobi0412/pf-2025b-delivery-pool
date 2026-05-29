package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;

public record PoolRosterRiderDTO(
    Long id,
    String name,
    String phone,
    @JsonProperty("current_cash_amount")
    BigDecimal currentCashAmount,
    @JsonProperty("cash_limit")
    BigDecimal cashLimit,
    @JsonProperty("cash_settlement_blocked")
    Boolean cashSettlementBlocked,
    @JsonProperty("settlement_required")
    Boolean settlementRequired,

    @JsonProperty("settlement_due_business_id")
    Long settlementDueBusinessId,

    @JsonProperty("settlement_due_business_name")
    String settlementDueBusinessName,

    @JsonProperty("settlement_due_deadline_at")
    java.time.LocalDateTime settlementDueDeadlineAt
) {
}
