package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RiderPlanningCoordinatesEffectiveStartTest {

    @Test
    void usesInTravelDestinationWhenGpsFresh() {
        Rider r = new Rider();
        r.setLatitude(-34.6);
        r.setLongitude(-58.38);
        r.setLocationUpdatedAt(LocalDateTime.now());

        Business b = new Business();
        b.setLatitude(-34.61);
        b.setLongitude(-58.39);

        Order active = new Order();
        active.setId(10L);
        active.setStatus(OrderStatus.IN_TRAVEL);
        active.setBusiness(b);
        active.setDestinationLatitude(-34.62);
        active.setDestinationLongitude(-58.40);

        Optional<double[]> start = RiderPlanningCoordinates.resolveEffectiveStartLatLon(r, List.of(active), 600, false);
        assertEquals(-34.62, start.orElseThrow()[0], 1e-6);
        assertEquals(-58.40, start.orElseThrow()[1], 1e-6);
    }
}
