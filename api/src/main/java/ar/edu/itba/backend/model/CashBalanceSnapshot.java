package ar.edu.itba.backend.model;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Snapshot inmutable de balances inter-comercio al cerrar liquidación (spec 021).
 */
public record CashBalanceSnapshot(
    @JsonProperty("pool_id")
    Long poolId,
    @JsonProperty("liquidation_id")
    Long liquidationId,
    @JsonProperty("period_start")
    LocalDateTime periodStart,
    @JsonProperty("period_end")
    LocalDateTime periodEnd,
    @JsonProperty("lines")
    List<CashBalanceLine> lines,
    @JsonProperty("pool_cash_collected_total")
    BigDecimal poolCashCollectedTotal,
    @JsonProperty("pool_cash_settled_confirmed_total")
    BigDecimal poolCashSettledConfirmedTotal,
    @JsonProperty("reconciliation_ok")
    boolean reconciliationOk
) {

    public record CashBalanceLine(
        @JsonProperty("business_id")
        Long businessId,
        @JsonProperty("business_name")
        String businessName,
        @JsonProperty("cash_origin_total")
        BigDecimal cashOriginTotal,
        @JsonProperty("cash_destination_total")
        BigDecimal cashDestinationTotal,
        @JsonProperty("service_cost")
        BigDecimal serviceCost,
        @JsonProperty("net_balance")
        BigDecimal netBalance,
        @JsonProperty("action")
        CashBalanceAction action
    ) {
    }

    public enum CashBalanceAction {
        PAY_TO_ADMIN,
        RECEIVE_FROM_ADMIN,
        BALANCED
    }
}
