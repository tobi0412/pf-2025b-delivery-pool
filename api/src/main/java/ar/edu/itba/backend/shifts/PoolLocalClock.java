package ar.edu.itba.backend.shifts;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.util.CashDefaults;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;

/** Reloj del pool para comparar turnos con la zona operativa (p. ej. Argentina). */
public final class PoolLocalClock {

    private PoolLocalClock() {
    }

    public static ZoneId zone(Pool pool) {
        if (pool != null && pool.getDailyCashCompensationTimezone() != null) {
            try {
                return ZoneId.of(pool.getDailyCashCompensationTimezone().trim());
            } catch (Exception ignored) {
                // fallback
            }
        }
        return ZoneId.of(CashDefaults.DEFAULT_DAILY_COMPENSATION_TIMEZONE);
    }

    public static LocalDateTime now(Pool pool) {
        return LocalDateTime.now(zone(pool));
    }

    public static LocalDate today(Pool pool) {
        return LocalDate.now(zone(pool));
    }
}
