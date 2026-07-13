package ar.edu.itba.backend.integration.nfr;

import ar.edu.itba.backend.support.nfr.NfrLatencyStats;
import ar.edu.itba.backend.support.nfr.NfrMetricsReporter;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Latencia API y RPS sobre servidor embebido (HTTP real + stack Spring + H2).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class NfrApiHttpBenchmarkTest {

    private static final int WARMUP = 15;
    private static final int LATENCY_SAMPLES = 100;
    private static final int RPS_TOTAL = 200;
    private static final int RPS_CONCURRENCY = 10;

    @Autowired
    private TestRestTemplate restTemplate;

    @Test
    void measureHealthLatencyAndRps() throws InterruptedException {
        NfrMetricsReporter.section("Latencia API HTTP embebida");
        NfrMetricsReporter.note("entorno=SpringBoot_RANDOM_PORT profile=test endpoint=/health");

        String url = "/health";

        for (int i = 0; i < WARMUP; i++) {
            restTemplate.getForEntity(url, String.class);
        }

        List<Double> sequentialMs = new ArrayList<>(LATENCY_SAMPLES);
        for (int i = 0; i < LATENCY_SAMPLES; i++) {
            long start = System.nanoTime();
            ResponseEntity<String> response = restTemplate.getForEntity(url, String.class);
            assertTrue(response.getStatusCode().is2xxSuccessful());
            sequentialMs.add(NfrLatencyStats.toMillis(start));
        }

        NfrLatencyStats.Summary latency = NfrLatencyStats.fromSamplesMs(sequentialMs);
        NfrLatencyStats.reportLatency("api_latency", "sequential", "/health", latency);

        List<Double> concurrentMs = Collections.synchronizedList(new ArrayList<>(RPS_TOTAL));
        AtomicInteger successes = new AtomicInteger();
        AtomicInteger failures = new AtomicInteger();
        ExecutorService pool = Executors.newFixedThreadPool(RPS_CONCURRENCY);
        CountDownLatch startGate = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(RPS_TOTAL);

        long wallStart = System.nanoTime();
        for (int i = 0; i < RPS_TOTAL; i++) {
            pool.submit(() -> {
                try {
                    startGate.await(30, TimeUnit.SECONDS);
                    long t0 = System.nanoTime();
                    ResponseEntity<String> response = restTemplate.getForEntity(url, String.class);
                    double elapsed = NfrLatencyStats.toMillis(t0);
                    if (response.getStatusCode().is2xxSuccessful()) {
                        successes.incrementAndGet();
                        concurrentMs.add(elapsed);
                    } else {
                        failures.incrementAndGet();
                    }
                } catch (Exception e) {
                    failures.incrementAndGet();
                } finally {
                    done.countDown();
                }
            });
        }
        startGate.countDown();
        assertTrue(done.await(120, TimeUnit.SECONDS), "RPS benchmark timeout");
        pool.shutdownNow();

        long wallMs = Math.max(1, (System.nanoTime() - wallStart) / 1_000_000);
        double rps = successes.get() / (wallMs / 1000.0);

        NfrMetricsReporter.metric("api_rps", "concurrent", "/health", "total_requests", RPS_TOTAL, "requests");
        NfrMetricsReporter.metric("api_rps", "concurrent", "/health", "concurrency", RPS_CONCURRENCY, "workers");
        NfrMetricsReporter.metric("api_rps", "concurrent", "/health", "success", successes.get(), "requests");
        NfrMetricsReporter.metric("api_rps", "concurrent", "/health", "failures", failures.get(), "requests");
        NfrMetricsReporter.metric("api_rps", "concurrent", "/health", "wall_ms", wallMs, "ms");
        NfrMetricsReporter.metric("api_rps", "concurrent", "/health", "rps", rps, "req_per_s");

        NfrLatencyStats.Summary concurrentLatency = NfrLatencyStats.fromSamplesMs(new ArrayList<>(concurrentMs));
        NfrLatencyStats.reportLatency("api_latency", "concurrent", "/health", concurrentLatency);
    }
}
