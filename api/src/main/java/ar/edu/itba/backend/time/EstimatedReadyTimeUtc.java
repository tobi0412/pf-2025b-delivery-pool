package ar.edu.itba.backend.time;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

/**
 * {@code estimated_ready_time} se persiste como {@link LocalDateTime} en reloj UTC (columna sin zona).
 * El API usa {@link Instant}; la conversión vive solo aquí.
 */
public final class EstimatedReadyTimeUtc {

    private EstimatedReadyTimeUtc() {
    }

    public static LocalDateTime toStored(Instant instant) {
        if (instant == null) {
            return null;
        }
        return LocalDateTime.ofInstant(instant, ZoneOffset.UTC);
    }

    public static Instant toInstant(LocalDateTime storedUtc) {
        if (storedUtc == null) {
            return null;
        }
        return storedUtc.atOffset(ZoneOffset.UTC).toInstant();
    }

    public static boolean isDue(LocalDateTime storedUtc) {
        Instant eta = toInstant(storedUtc);
        return eta != null && !eta.isAfter(Instant.now());
    }

    public static LocalDateTime nowStored() {
        return LocalDateTime.now(ZoneOffset.UTC);
    }
}
