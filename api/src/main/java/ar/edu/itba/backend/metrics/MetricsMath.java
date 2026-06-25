package ar.edu.itba.backend.metrics;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public final class MetricsMath {

    private MetricsMath() {
    }

    public static Double ratio(long numerator, long denominator) {
        if (denominator <= 0) {
            return null;
        }
        return BigDecimal.valueOf(numerator)
            .divide(BigDecimal.valueOf(denominator), 4, RoundingMode.HALF_UP)
            .doubleValue();
    }

    public static Double average(List<Double> values) {
        if (values.isEmpty()) {
            return null;
        }
        double sum = 0;
        for (double value : values) {
            sum += value;
        }
        return BigDecimal.valueOf(sum / values.size()).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    public static Double roundOneDecimal(double value) {
        return BigDecimal.valueOf(value).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    public static Double median(List<Double> values) {
        if (values.isEmpty()) {
            return null;
        }
        List<Double> sorted = new ArrayList<>(values);
        Collections.sort(sorted);
        int mid = sorted.size() / 2;
        if (sorted.size() % 2 == 0) {
            return BigDecimal.valueOf((sorted.get(mid - 1) + sorted.get(mid)) / 2.0)
                .setScale(1, RoundingMode.HALF_UP)
                .doubleValue();
        }
        return BigDecimal.valueOf(sorted.get(mid)).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    public static Double percentile(List<Double> values, double percentile) {
        if (values.isEmpty()) {
            return null;
        }
        List<Double> sorted = new ArrayList<>(values);
        Collections.sort(sorted);
        int index = (int) Math.ceil(percentile * sorted.size()) - 1;
        index = Math.max(0, Math.min(index, sorted.size() - 1));
        return roundOneDecimal(sorted.get(index));
    }

    public static BigDecimal divide(BigDecimal numerator, long denominator) {
        if (denominator <= 0 || numerator == null) {
            return null;
        }
        return numerator.divide(BigDecimal.valueOf(denominator), 2, RoundingMode.HALF_UP);
    }
}
