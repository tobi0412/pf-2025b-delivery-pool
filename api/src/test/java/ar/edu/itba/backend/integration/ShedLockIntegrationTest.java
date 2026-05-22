package ar.edu.itba.backend.integration;

import net.javacrumbs.shedlock.core.LockConfiguration;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.core.SimpleLock;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
class ShedLockIntegrationTest {

    @Autowired
    private LockProvider lockProvider;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void shedlockTableExists() {
        Integer count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM shedlock", Integer.class);
        assertNotNull(count);
        assertTrue(count >= 0);
    }

    @Test
    void onlyOneReplicaAcquiresSameLock() {
        LockConfiguration config = new LockConfiguration(
            Instant.now(),
            "shedlock-it-test",
            Duration.ofMinutes(1),
            Duration.ofSeconds(10)
        );

        Optional<SimpleLock> first = lockProvider.lock(config);
        assertTrue(first.isPresent(), "first lock should be acquired");

        Optional<SimpleLock> second = lockProvider.lock(config);
        assertFalse(second.isPresent(), "second lock should be rejected while first is held");

        first.get().unlock();
    }
}
