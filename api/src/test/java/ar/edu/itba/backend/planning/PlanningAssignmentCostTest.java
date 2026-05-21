package ar.edu.itba.backend.planning;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PlanningAssignmentCostTest {

    @Test
    void shipmentCostIncludesPickupToDeliveryLeg() {
        var shipment = PlanningTestFixtures.shipment(
            1, 1, -34.60, -58.38, 5, -34.65, -58.45
        );
        var full = PlanningAssignmentCost.estimateShipmentMeters(
            PlanningTestFixtures.haversineEstimator(),
            -34.70, -58.50,
            shipment,
            0,
            10_000,
            false
        ).orElseThrow();
        var pickupOnly = PlanningTestFixtures.haversineEstimator()
            .estimateMeters(-34.70, -58.50, -34.60, -58.38)
            .orElseThrow();

        assertTrue(full.totalMeters() > pickupOnly);
    }

    @Test
    void nominalPositionAfterAssignUsesDestinationWhenPresent() {
        var shipment = PlanningTestFixtures.shipmentNear(1, 1, -34.60, -58.38, 5);
        double[] pos = PlanningAssignmentCost.nominalPositionAfterAssign(shipment);
        assertEquals(shipment.destinationLatitude(), pos[0], 1e-6);
        assertEquals(shipment.destinationLongitude(), pos[1], 1e-6);
    }
}
