package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.util.List;

public record PoolAdminFinancialDTO(
    @JsonProperty("pool_total_cost") BigDecimal poolTotalCost,
    @JsonProperty("penalties_total") BigDecimal penaltiesTotal,
    @JsonProperty("cash_collected_total") BigDecimal cashCollectedTotal,
    @JsonProperty("cash_settled_total") BigDecimal cashSettledTotal,
    @JsonProperty("pending_daily_compensation_cycles") long pendingDailyCompensationCycles,
    @JsonProperty("riders_cash_blocked_count") long ridersCashBlockedCount,
    @JsonProperty("business_balances") List<BusinessEquityRowDTO> businessBalances
) {}
