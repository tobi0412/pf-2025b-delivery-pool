package ar.edu.itba.backend.support.nfr;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public final class NfrLatencyStats {

    public record Summary(
        long count,
        double avgMs,
        double p50Ms,
        double p95Ms,
        double p99Ms,
        double maxMs
    ) {}

    private NfrLatencyStats() {
    }

    public static Summary fromSamplesMs(List<Double> millis) {
        if (millis.isEmpty()) {
            return new Summary(0, 0, 0, 0, 0, 0);
        }
        List<Double> sorted = new ArrayList<>(millis);
        Collections.sort(sorted);
        double sum = 0;
        for (double v : sorted) {
            sum += v;
        }
        return new Summary(
            sorted.size(),
            sum / sorted.size(),
            percentile(sorted, 50),
            percentile(sorted, 95),
            percentile(sorted, 99),
            sorted.get(sorted.size() - 1)
        );
    }

    public static double toMillis(long startNano) {
        return (System.nanoTime() - startNano) / 1_000_000.0;
    }

    private static double percentile(List<Double> sortedAsc, int p) {
        if (sortedAsc.isEmpty()) {
            return 0;
        }
        int idx = Math.min(sortedAsc.size() - 1, (int) Math.ceil(p / 100.0 * sortedAsc.size()) - 1);
        return sortedAsc.get(Math.max(0, idx));
    }

    public static void reportLatency(
        String category,
        String scenario,
        String endpoint,
        Summary summary
    ) {
        NfrMetricsReporter.metric(category, scenario, endpoint, "count", summary.count(), "requests");
        NfrMetricsReporter.metric(category, scenario, endpoint, "avg_ms", summary.avgMs(), "ms");
        NfrMetricsReporter.metric(category, scenario, endpoint, "p50_ms", summary.p50Ms(), "ms");
        NfrMetricsReporter.metric(category, scenario, endpoint, "p95_ms", summary.p95Ms(), "ms");
        NfrMetricsReporter.metric(category, scenario, endpoint, "p99_ms", summary.p99Ms(), "ms");
        NfrMetricsReporter.metric(category, scenario, endpoint, "max_ms", summary.maxMs(), "ms");
    }
}
