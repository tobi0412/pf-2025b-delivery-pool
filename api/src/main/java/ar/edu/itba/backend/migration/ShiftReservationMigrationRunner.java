package ar.edu.itba.backend.migration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * One-shot migration from rider_shift_bookings to shift_reservations/events.
 * Enable with app.shifts.migrate-bookings-to-reservations=true (default false).
 */
@Component
@ConditionalOnProperty(name = "app.shifts.migrate-bookings-to-reservations", havingValue = "true")
public class ShiftReservationMigrationRunner {

    private static final Logger log = LoggerFactory.getLogger(ShiftReservationMigrationRunner.class);

    private final JdbcTemplate jdbcTemplate;

    public ShiftReservationMigrationRunner(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void migrate() {
        if (!legacyTableExists()) {
            log.info("shift_reservation_migration: rider_shift_bookings not found, skipping");
            return;
        }
        log.warn("shift_reservation_migration: running V001__split_shift_reservations.sql");
        String sql = loadSql();
        for (String statement : sql.split(";")) {
            String trimmed = statement.trim();
            if (!trimmed.isEmpty() && !trimmed.startsWith("--")) {
                jdbcTemplate.execute(trimmed);
            }
        }
        log.warn("shift_reservation_migration: completed");
    }

    private boolean legacyTableExists() {
        Integer count = jdbcTemplate.queryForObject(
            """
            SELECT COUNT(*) FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'rider_shift_bookings'
            """,
            Integer.class
        );
        return count != null && count > 0;
    }

    private static String loadSql() {
        try {
            return new ClassPathResource("db/migration/V001__split_shift_reservations.sql")
                .getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to load migration SQL", e);
        }
    }
}
