package ar.edu.itba.backend.planning;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class PlanningNominalSpeedTest {

    @Test
    void usesPeakSpeedDuringPeakHours() {
        var policies = PlanningTestFixtures.defaultPolicies();
        var noon = PlanningTestFixtures.BASE_TIME;
        assertEquals(6.0, PlanningNominalSpeed.metersPerSecond(noon, policies));
        assertEquals(150L, PlanningNominalSpeed.secondsForMeters(900, noon, policies));
    }

    @Test
    void usesOffPeakSpeedOutsidePeakWindow() {
        var policies = PlanningTestFixtures.defaultPolicies();
        var evening = PlanningTestFixtures.BASE_TIME.withHour(18);
        assertEquals(9.0, PlanningNominalSpeed.metersPerSecond(evening, policies));
        assertEquals(100L, PlanningNominalSpeed.secondsForMeters(900, evening, policies));
    }
}
