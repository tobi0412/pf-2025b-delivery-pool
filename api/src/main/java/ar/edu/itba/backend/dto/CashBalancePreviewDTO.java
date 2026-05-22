package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.CashBalanceSnapshot;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record CashBalancePreviewDTO(
    @JsonProperty("pool_id")
    Long poolId,
    @JsonProperty("liquidation_id")
    Long liquidationId,
    @JsonProperty("period_start")
    LocalDateTime periodStart,
    @JsonProperty("period_end")
    LocalDateTime periodEnd,
    @JsonProperty("preview")
    boolean preview,
    @JsonProperty("lines")
    List<CashBalanceSnapshot.CashBalanceLine> lines,
    @JsonProperty("pool_cash_collected_total")
    BigDecimal poolCashCollectedTotal,
    @JsonProperty("pool_cash_settled_confirmed_total")
    BigDecimal poolCashSettledConfirmedTotal,
    @JsonProperty("reconciliation_ok")
    boolean reconciliationOk
) {

    public static CashBalancePreviewDTO fromSnapshot(CashBalanceSnapshot snapshot, boolean preview) {
        return new CashBalancePreviewDTO(
            snapshot.poolId(),
            snapshot.liquidationId(),
            snapshot.periodStart(),
            snapshot.periodEnd(),
            preview,
            snapshot.lines(),
            snapshot.poolCashCollectedTotal(),
            snapshot.poolCashSettledConfirmedTotal(),
            snapshot.reconciliationOk()
        );
    }
}
