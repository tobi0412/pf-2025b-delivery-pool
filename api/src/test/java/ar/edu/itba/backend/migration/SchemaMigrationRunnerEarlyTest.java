package ar.edu.itba.backend.migration;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.DefaultListableBeanFactory;
import org.springframework.beans.factory.support.RootBeanDefinition;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;

class SchemaMigrationRunnerEarlyTest {

    @Test
    void migratesBeforeJpaValidationWhenValidateModeIsEnabled() {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
                "jdbc:h2:mem:early_shift_migration;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
                "sa",
                ""
        );
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("CREATE TABLE pools (id BIGINT PRIMARY KEY)");
        jdbc.execute("CREATE TABLE riders (id BIGINT PRIMARY KEY)");
        jdbc.execute("CREATE TABLE pool_shift_slots (id BIGINT PRIMARY KEY)");
        jdbc.execute("CREATE TABLE liquidations (id BIGINT PRIMARY KEY)");
        jdbc.execute("CREATE TABLE orders (id BIGINT PRIMARY KEY)");
        jdbc.execute("""
                CREATE TABLE schema_migrations (
                    version VARCHAR(32) PRIMARY KEY,
                    applied_at TIMESTAMP NOT NULL
                )
                """);
        for (int version = 2; version <= 12; version++) {
            jdbc.update(
                    "INSERT INTO schema_migrations(version, applied_at) VALUES (?, ?)",
                    "V%03d".formatted(version),
                    LocalDateTime.now()
            );
        }

        SchemaMigrationRunner runner = new SchemaMigrationRunner(
                dataSource,
                "validate"
        );

        runner.afterPropertiesSet();

        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM schema_migrations WHERE version = 'V013'",
                Integer.class
        ));
        assertEquals(1, tableCount(jdbc, "shift_reservations"));
        assertEquals(1, tableCount(jdbc, "shift_reservation_events"));
        assertEquals(1, tableCount(jdbc, "pool_shift_slot_exceptions"));
        assertEquals(1, tableCount(jdbc, "rider_honorario_adjustments"));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM schema_migrations WHERE version = 'V016'",
                Integer.class
        ));
    }

    @Test
    void makesJpaEntityManagerFactoryDependOnMigrationRunner() {
        DefaultListableBeanFactory factory = new DefaultListableBeanFactory();
        factory.registerBeanDefinition("entityManagerFactory", new RootBeanDefinition(Object.class));
        factory.registerBeanDefinition("schemaMigrationRunner", new RootBeanDefinition(Object.class));

        SchemaMigrationDependencyConfig.schemaMigrationBeforeJpa().postProcessBeanFactory(factory);

        assertArrayEquals(
                new String[]{"schemaMigrationRunner"},
                factory.getBeanDefinition("entityManagerFactory").getDependsOn()
        );
    }

    private int tableCount(JdbcTemplate jdbc, String name) {
        return jdbc.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = ?",
                Integer.class,
                name
        );
    }
}
