package ar.edu.itba.backend.planning;

import java.time.LocalDateTime;

/**
 * Velocidad nominal urbana por franja horaria (§13.8).
 */
public final class PlanningNominalSpeed {

    private PlanningNominalSpeed() {
    }

    public static double metersPerSecond(LocalDateTime now, PlanningPoliciesSnapshot policies) {
        int hour = now.getHour();
        if (hour >= policies.peakTrafficHourStart() && hour < policies.peakTrafficHourEnd()) {
            return policies.nominalSpeedPeakMetersPerSecond();
        }
        return policies.nominalSpeedOffPeakMetersPerSecond();
    }

    public static long secondsForMeters(double meters, LocalDateTime now, PlanningPoliciesSnapshot policies) {
        double speed = metersPerSecond(now, policies);
        if (speed <= 0) {
            speed = 8.0;
        }
        return (long) Math.ceil(meters / speed);
    }
}
