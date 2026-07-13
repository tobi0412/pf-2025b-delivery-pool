package ar.edu.itba.backend.support.nfr;

/**
 * Salida parseable por {@code scripts/nfr-benchmark.sh} → informe markdown.
 */
public final class NfrMetricsReporter {

    private NfrMetricsReporter() {
    }

    public static void section(String title) {
        System.out.println("NFR_SECTION " + sanitize(title));
    }

    public static void metric(
        String category,
        String scenario,
        String endpoint,
        String metric,
        double value,
        String unit
    ) {
        System.out.printf(
            "NFR_METRIC category=%s scenario=%s endpoint=%s metric=%s value=%.3f unit=%s%n",
            sanitize(category),
            sanitize(scenario),
            sanitize(endpoint),
            sanitize(metric),
            value,
            sanitize(unit)
        );
    }

    public static void metric(
        String category,
        String scenario,
        String endpoint,
        String metric,
        long value,
        String unit
    ) {
        metric(category, scenario, endpoint, metric, (double) value, unit);
    }

    public static void note(String text) {
        System.out.println("NFR_NOTE " + sanitize(text));
    }

    private static String sanitize(String raw) {
        if (raw == null || raw.isBlank()) {
            return "-";
        }
        return raw.replace(' ', '_').replace('=', '-');
    }
}
