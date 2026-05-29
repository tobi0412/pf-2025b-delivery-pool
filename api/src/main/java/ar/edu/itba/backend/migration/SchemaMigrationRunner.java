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
import java.time.LocalDateTime;
import java.util.List;

/**
 * Applies idempotent SQL migrations V002+ tracked in schema_migrations (prod ddl-auto=validate).
 */
@Component
@ConditionalOnProperty(name = "app.db.schema-migrations.enabled", havingValue = "true", matchIfMissing = true)
public class SchemaMigrationRunner {

    private static final Logger log = LoggerFactory.getLogger(SchemaMigrationRunner.class);

    private static final List<String> MIGRATIONS = List.of(
        "V002__cash_settlement_bilateral.sql",
        "V003__liquidation_cash_balance_snapshot.sql",
        "V004__rider_cash_limit_exceeded_at.sql",
        "V005__cash_compensation_cycles.sql",
        "V006__settlement_grace.sql",
        "V007__pool_discovery_join_requests.sql",
        "V008__drop_rider_available.sql",
        "V009__shedlock.sql",
        "V010__rider_payouts.sql",
        "V011__liquidation_payment_proofs.sql",
        "V012__daily_cash_compensation_always_on.sql"
    );

    private final JdbcTemplate jdbcTemplate;

    public SchemaMigrationRunner(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void migrate() {
        ensureMigrationsTable();
        for (String file : MIGRATIONS) {
            String version = file.substring(0, file.indexOf("__"));
            if (isApplied(version)) {
                continue;
            }
            log.info("schema_migration: applying {}", file);
            applySql(loadSql(file));
            markApplied(version);
            log.info("schema_migration: {} done", version);
        }
    }

    private void ensureMigrationsTable() {
        jdbcTemplate.execute(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version VARCHAR(32) PRIMARY KEY,
                applied_at TIMESTAMP NOT NULL
            )
            """
        );
    }

    private boolean isApplied(String version) {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM schema_migrations WHERE version = ?",
            Integer.class,
            version
        );
        return count != null && count > 0;
    }

    private void markApplied(String version) {
        jdbcTemplate.update(
            "INSERT INTO schema_migrations(version, applied_at) VALUES (?, ?)",
            version,
            LocalDateTime.now()
        );
    }

    private void applySql(String sql) {
        StringBuilder cleaned = new StringBuilder();
        for (String line : sql.split("\n")) {
            String trimmed = line.trim();
            if (trimmed.isEmpty() || trimmed.startsWith("--")) {
                continue;
            }
            cleaned.append(line).append('\n');
        }
        for (String statement : cleaned.toString().split(";")) {
            String trimmed = statement.trim();
            if (!trimmed.isEmpty()) {
                jdbcTemplate.execute(trimmed);
            }
        }
    }

    private static String loadSql(String filename) {
        try {
            return new ClassPathResource("db/migration/" + filename)
                .getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to load migration " + filename, e);
        }
    }
}
