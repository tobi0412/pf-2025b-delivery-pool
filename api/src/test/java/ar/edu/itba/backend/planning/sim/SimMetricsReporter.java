package ar.edu.itba.backend.planning.sim;

public final class SimMetricsReporter {

    private SimMetricsReporter() {
    }

    public static void metric(
        String category,
        String scenario,
        String metric,
        double value,
        String unit
    ) {
        System.out.printf(
            "SIM_METRIC category=%s scenario=%s metric=%s value=%.4f unit=%s%n",
            sanitize(category),
            sanitize(scenario),
            sanitize(metric),
            value,
            sanitize(unit)
        );
    }

    public static void note(String text) {
        System.out.println("SIM_NOTE " + sanitize(text));
    }

    private static String sanitize(String raw) {
        if (raw == null || raw.isBlank()) {
            return "-";
        }
        return raw.replace(' ', '_').replace('=', '-');
    }
}
