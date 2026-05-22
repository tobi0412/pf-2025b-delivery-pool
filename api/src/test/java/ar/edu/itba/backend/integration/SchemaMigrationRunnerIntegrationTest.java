package ar.edu.itba.backend.integration;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@TestPropertySource(properties = "app.db.schema-migrations.enabled=true")
class SchemaMigrationRunnerIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void appliesV002ThroughV009Once() {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM schema_migrations WHERE version IN ('V002', 'V003', 'V004', 'V009')",
            Integer.class
        );
        assertNotNull(count);
        assertEquals(4, count);
    }
}
