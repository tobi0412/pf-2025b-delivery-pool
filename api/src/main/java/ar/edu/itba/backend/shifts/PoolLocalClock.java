package ar.edu.itba.backend.shifts;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.util.CashDefaults;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;

/** Reloj operativo global para turnos. Todos los pools trabajan en la misma zona. */
public final class PoolLocalClock {

    private static final ZoneId OPERATIONAL_ZONE = ZoneId.of(
        System.getenv().getOrDefault(
            "OPERATIONAL_TIMEZONE",
            CashDefaults.DEFAULT_DAILY_COMPENSATION_TIMEZONE
        )
    );

    private PoolLocalClock() {
    }

    public static ZoneId zone(Pool ignoredPool) {
        return OPERATIONAL_ZONE;
    }

    public static LocalDateTime now(Pool pool) {
        return LocalDateTime.now(zone(pool));
    }

    public static LocalDate today(Pool pool) {
        return LocalDate.now(zone(pool));
    }

    public static Instant instant() {
        return Instant.now();
    }

    public static Instant toInstant(LocalDateTime localDateTime) {
        return localDateTime.atZone(OPERATIONAL_ZONE).toInstant();
    }

    public static LocalDateTime fromInstant(Instant instant) {
        return LocalDateTime.ofInstant(instant, OPERATIONAL_ZONE);
    }
}
