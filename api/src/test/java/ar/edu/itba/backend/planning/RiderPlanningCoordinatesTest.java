package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.model.Rider;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RiderPlanningCoordinatesTest {

    @Test
    void rejectsStaleGps() {
        Rider r = new Rider();
        r.setLatitude(-34.6);
        r.setLongitude(-58.38);
        r.setLocationUpdatedAt(LocalDateTime.now().minusMinutes(30));
        Optional<double[]> pos = RiderPlanningCoordinates.resolvePlanningLatLon(r, 600, false);
        assertTrue(pos.isEmpty());
    }

    @Test
    void acceptsRecentGps() {
        Rider r = new Rider();
        r.setLatitude(-34.6);
        r.setLongitude(-58.38);
        r.setLocationUpdatedAt(LocalDateTime.now().minusSeconds(30));
        Optional<double[]> pos = RiderPlanningCoordinates.resolvePlanningLatLon(r, 600, false);
        assertTrue(pos.isPresent());
    }

    @Test
    void legacyWithoutTimestampOptional() {
        Rider r = new Rider();
        r.setLatitude(-34.6);
        r.setLongitude(-58.38);
        assertTrue(RiderPlanningCoordinates.resolvePlanningLatLon(r, 600, true).isPresent());
        assertFalse(RiderPlanningCoordinates.resolvePlanningLatLon(r, 600, false).isPresent());
    }
}
