package ar.edu.itba.backend.migration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Applies idempotent SQL migrations V002+ tracked in schema_migrations (prod ddl-auto=validate).
 */
@Component
@ConditionalOnProperty(name = "app.db.schema-migrations.enabled", havingValue = "true", matchIfMissing = true)
public class SchemaMigrationRunner implements InitializingBean {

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
        "V012__daily_cash_compensation_always_on.sql",
        "V013__weekly_shift_subscriptions.sql",
        "V014__shift_checkout_hardening.sql",
        "V015__rider_honorario_adjustments_id.sql",
        "V016__rider_honorario_adjustments_clean.sql",
        "V017__planning_run_snapshots.sql",
        "V018__admin_profiles_and_pool_admin_auth.sql"
    );

    private final JdbcTemplate jdbcTemplate;
    private final SqlMigrationExecutor sqlMigrationExecutor;
    private final TransactionTemplate transactionTemplate;
    private final String ddlAuto;

    public SchemaMigrationRunner(
        DataSource dataSource,
        @Value("${spring.jpa.hibernate.ddl-auto:create}") String ddlAuto
    ) {
        this.jdbcTemplate = new JdbcTemplate(dataSource);
        this.sqlMigrationExecutor = new SqlMigrationExecutor(jdbcTemplate);
        this.transactionTemplate = new TransactionTemplate(new DataSourceTransactionManager(dataSource));
        this.ddlAuto = ddlAuto;
    }

    /**
     * En producción Hibernate usa validate: las migraciones deben correr antes de construir JPA.
     * Con create/update se mantienen en ApplicationReady para que exista el esquema base.
     */
    @Override
    public void afterPropertiesSet() {
        if (requiresPreJpaMigration()) {
            migrate();
        }
    }

    @EventListener(ApplicationReadyEvent.class)
    public void migrateAfterStartup() {
        if (!requiresPreJpaMigration()) {
            migrate();
        }
    }

    public void migrate() {
        transactionTemplate.executeWithoutResult(status -> migrateInTransaction());
    }

    private void migrateInTransaction() {
        ensureMigrationsTable();
        for (String file : MIGRATIONS) {
            String version = file.substring(0, file.indexOf("__"));
            if (isApplied(version)) {
                continue;
            }
            log.info("schema_migration: applying {}", file);
            sqlMigrationExecutor.executeClasspathScript(
                "db/migration/" + file,
                SqlMigrationExecutor.CommentMode.STRIP_LINE_COMMENTS
            );
            markApplied(version);
            log.info("schema_migration: {} done", version);
        }
    }

    private boolean requiresPreJpaMigration() {
        return "validate".equalsIgnoreCase(ddlAuto);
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

}
