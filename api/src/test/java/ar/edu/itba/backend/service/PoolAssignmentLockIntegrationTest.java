package ar.edu.itba.backend.service;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
class PoolAssignmentLockIntegrationTest {

    @Autowired
    private PoolAssignmentLock poolAssignmentLock;

    @Test
    void failedPlanningReleasesTheLocalLockForAnotherThread() throws Exception {
        long poolId = 82L;
        assertThrows(IllegalStateException.class, () ->
                poolAssignmentLock.runExclusive(poolId, () -> {
                    throw new IllegalStateException("Planning failed");
                }));

        // Re-entering on the same thread would hide a leaked ReentrantLock.
        CountDownLatch entered = new CountDownLatch(1);
        Thread worker = Thread.ofPlatform().daemon().start(() ->
                poolAssignmentLock.runExclusive(poolId, entered::countDown));
        assertTrue(entered.await(5, TimeUnit.SECONDS), "Next planner could not enter");
        worker.join(1000);
    }

    @Test
    void runExclusive_allowsOnlyOneConcurrentRunnerPerPool() throws Exception {
        AtomicInteger concurrent = new AtomicInteger(0);
        AtomicInteger maxConcurrent = new AtomicInteger(0);
        CountDownLatch start = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(2);

        Runnable work = () -> {
            try {
                start.await(5, TimeUnit.SECONDS);
                poolAssignmentLock.runExclusive(42L, () -> {
                    int now = concurrent.incrementAndGet();
                    maxConcurrent.updateAndGet(prev -> Math.max(prev, now));
                    try {
                        Thread.sleep(200);
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                    concurrent.decrementAndGet();
                });
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                done.countDown();
            }
        };

        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            pool.submit(work);
            pool.submit(work);
            start.countDown();
            assertTrue(done.await(10, TimeUnit.SECONDS));
        }

        assertEquals(1, maxConcurrent.get());
    }

    @Test
    void advisoryKey_isStablePerPool() {
        assertEquals(PoolAssignmentLock.advisoryKey(7L), PoolAssignmentLock.advisoryKey(7L));
        assertTrue(PoolAssignmentLock.advisoryKey(1L) != PoolAssignmentLock.advisoryKey(2L));
    }
}
