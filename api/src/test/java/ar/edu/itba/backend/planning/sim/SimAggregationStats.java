package ar.edu.itba.backend.planning.sim;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

final class SimAggregationStats {

    record Summary(double mean, double stdDev, int n) {}

    private SimAggregationStats() {
    }

    static Summary summarize(List<Double> values) {
        if (values.isEmpty()) {
            return new Summary(0, 0, 0);
        }
        double sum = 0;
        for (double v : values) {
            sum += v;
        }
        double mean = sum / values.size();
        if (values.size() == 1) {
            return new Summary(mean, 0, 1);
        }
        double var = 0;
        for (double v : values) {
            var += (v - mean) * (v - mean);
        }
        var /= values.size() - 1;
        return new Summary(mean, Math.sqrt(var), values.size());
    }

    static List<Double> mapResults(List<PlanningDaySimulatorResult> results, java.util.function.ToDoubleFunction<PlanningDaySimulatorResult> fn) {
        List<Double> out = new ArrayList<>(results.size());
        for (PlanningDaySimulatorResult r : results) {
            out.add(fn.applyAsDouble(r));
        }
        return out;
    }

    static double percentile(List<Double> values, int p) {
        if (values.isEmpty()) {
            return 0;
        }
        List<Double> sorted = new ArrayList<>(values);
        Collections.sort(sorted);
        int idx = Math.min(sorted.size() - 1, (int) Math.ceil(p / 100.0 * sorted.size()) - 1);
        return sorted.get(Math.max(0, idx));
    }
}
