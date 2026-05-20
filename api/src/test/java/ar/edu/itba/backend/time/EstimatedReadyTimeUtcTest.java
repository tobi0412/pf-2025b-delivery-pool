package ar.edu.itba.backend.time;

import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class EstimatedReadyTimeUtcTest {

    @Test
    void isDue_whenStoredUtcIsInThePast() {
        var stored = EstimatedReadyTimeUtc.toStored(Instant.now().minusSeconds(3600));
        assertTrue(EstimatedReadyTimeUtc.isDue(stored));
    }

    @Test
    void isDue_falseWhenStoredUtcIsInTheFuture() {
        var stored = EstimatedReadyTimeUtc.toStored(Instant.now().plusSeconds(3600));
        assertFalse(EstimatedReadyTimeUtc.isDue(stored));
    }
}
