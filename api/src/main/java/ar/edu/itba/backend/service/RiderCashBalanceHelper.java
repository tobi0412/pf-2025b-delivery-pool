package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderCashBalanceDTO;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.util.CashDefaults;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public final class RiderCashBalanceHelper {

    private RiderCashBalanceHelper() {
    }

    public static RiderCashBalanceDTO toDto(Rider rider) {
        BigDecimal current = rider.getCurrentCashAmount() != null ? rider.getCurrentCashAmount() : BigDecimal.ZERO;
        BigDecimal limit = CashDefaults.effectiveRiderCashLimit(rider.getCashLimit());
        boolean blocked = Boolean.TRUE.equals(rider.getCashSettlementBlocked());
        boolean settlementRequired = current.compareTo(limit) >= 0 && current.compareTo(BigDecimal.ZERO) > 0;
        return new RiderCashBalanceDTO(current, limit, blocked, settlementRequired);
    }

    public static boolean isSettlementRequired(Rider rider) {
        BigDecimal current = rider.getCurrentCashAmount() != null ? rider.getCurrentCashAmount() : BigDecimal.ZERO;
        BigDecimal limit = CashDefaults.effectiveRiderCashLimit(rider.getCashLimit());
        return current.compareTo(limit) >= 0 && current.compareTo(BigDecimal.ZERO) > 0;
    }

    /** Actualiza cash_limit_exceeded_at según saldo vs tope. */
    public static void refreshCashLimitExceededAt(Rider rider) {
        if (isSettlementRequired(rider)) {
            if (rider.getCashLimitExceededAt() == null) {
                rider.setCashLimitExceededAt(LocalDateTime.now());
            }
        } else {
            rider.setCashLimitExceededAt(null);
        }
    }
}
