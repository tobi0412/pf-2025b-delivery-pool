package ar.edu.itba.backend.config;

import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.provider.jdbctemplate.JdbcTemplateLockProvider;
import net.javacrumbs.shedlock.spring.annotation.EnableSchedulerLock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;

import jakarta.annotation.PostConstruct;

@Configuration
@EnableSchedulerLock(defaultLockAtMostFor = "PT2M")
public class SchedulingConfig {

    private final JdbcTemplate jdbcTemplate;
    private final DataSource dataSource;

    public SchedulingConfig(JdbcTemplate jdbcTemplate, DataSource dataSource) {
        this.jdbcTemplate = jdbcTemplate;
        this.dataSource = dataSource;
    }

    @Bean
    public LockProvider lockProvider() {
        var builder = JdbcTemplateLockProvider.Configuration.builder()
            .withJdbcTemplate(new JdbcTemplate(dataSource));
        if (isPostgreSQL(dataSource)) {
            builder.usingDbTime();
        }
        return new JdbcTemplateLockProvider(builder.build());
    }

    /** Idempotente: prod vía V009; tests H2 sin schema migrations. */
    @PostConstruct
    public void ensureShedLockTable() {
        jdbcTemplate.execute(
            """
            CREATE TABLE IF NOT EXISTS shedlock (
                name VARCHAR(64) NOT NULL PRIMARY KEY,
                lock_until TIMESTAMP NOT NULL,
                locked_at TIMESTAMP NOT NULL,
                locked_by VARCHAR(255) NOT NULL
            )
            """
        );
    }

    private static boolean isPostgreSQL(DataSource dataSource) {
        try (Connection conn = dataSource.getConnection()) {
            return "PostgreSQL".equalsIgnoreCase(conn.getMetaData().getDatabaseProductName());
        } catch (SQLException e) {
            return false;
        }
    }
}
