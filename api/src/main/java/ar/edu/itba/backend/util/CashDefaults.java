package ar.edu.itba.backend.util;

import java.math.BigDecimal;
import java.time.LocalTime;

public final class CashDefaults {

    public static final BigDecimal DEFAULT_RIDER_CASH_LIMIT = new BigDecimal("500000");
    public static final BigDecimal DEFAULT_POOL_CASH_LIMIT = new BigDecimal("500000.00");
    public static final LocalTime DEFAULT_DAILY_COMPENSATION_CUT_TIME = LocalTime.of(23, 0);
    public static final String DEFAULT_DAILY_COMPENSATION_TIMEZONE = "America/Argentina/Buenos_Aires";

    private CashDefaults() {
    }

    public static BigDecimal effectiveRiderCashLimit(BigDecimal riderLimit) {
        return riderLimit != null ? riderLimit : DEFAULT_RIDER_CASH_LIMIT;
    }
}
