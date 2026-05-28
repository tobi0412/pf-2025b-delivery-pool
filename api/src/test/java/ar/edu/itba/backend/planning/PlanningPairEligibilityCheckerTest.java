package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.config.CashSettlementProperties;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PlanningPairEligibilityCheckerTest {

    private final PlanningPairEligibilityChecker checker =
        new PlanningPairEligibilityChecker(new CashSettlementProperties());

    private static final PlanningPoolContext POOL = new PlanningPoolContext(
        1L, -34.6037, -58.3816, 5000
    );

    @Test
    void allowsWhenNoCashAndInsideGeofence() {
        var agent = PlanningTestFixtures.agent(1, -34.604, -58.382, 0, true);
        var shipment = PlanningTestFixtures.shipmentNear(10, 1, -34.605, -58.383, 5);
        assertTrue(checker.rejectReason(agent, shipment, POOL).isEmpty());
    }

    @Test
    void rejectsCashOverLimit() {
        var agent = new PlanningAgentSnapshot(
            1, -34.604, -58.382, -34.604, -58.382, 0, true,
            null, PlanningTestFixtures.BASE_TIME.minusHours(1), 0, null,
            new BigDecimal("499000"), new BigDecimal("500000"), null
        );
        var shipment = new PlanningShipmentSnapshot(
            10, 1, -34.605, -58.383,
            PlanningTestFixtures.BASE_TIME.minusMinutes(5),
            null, -34.606, -58.384,
            new BigDecimal("2000"), "CASH"
        );
        assertEquals("cash_limit", checker.rejectReason(agent, shipment, POOL).orElseThrow());
    }

    @Test
    void graceAllowsCashAtDueBusinessEvenOverLimit() {
        CashSettlementProperties props = new CashSettlementProperties();
        props.setGraceEnabled(true);
        var graceChecker = new PlanningPairEligibilityChecker(props);
        var agent = new PlanningAgentSnapshot(
            1, -34.604, -58.382, -34.604, -58.382, 0, true,
            null, PlanningTestFixtures.BASE_TIME.minusHours(1), 0, null,
            new BigDecimal("1000"), new BigDecimal("1000"), 1L
        );
        var shipment = new PlanningShipmentSnapshot(
            10, 1L, -34.605, -58.383,
            PlanningTestFixtures.BASE_TIME.minusMinutes(5),
            null, -34.606, -58.384,
            new BigDecimal("2000"), "CASH"
        );
        assertTrue(graceChecker.rejectReason(agent, shipment, POOL).isEmpty());
    }

    @Test
    void rejectsPickupOutsideOperationRadius() {
        var agent = PlanningTestFixtures.agent(1, -34.604, -58.382, 0, true);
        var farPickup = PlanningTestFixtures.shipment(10, 1, -34.90, -58.70, 5, -34.91, -58.71);
        assertEquals("operation_radius", checker.rejectReason(agent, farPickup, POOL).orElseThrow());
    }

    @Test
    void rejectsDestinationOutsideGeofence() {
        var agent = PlanningTestFixtures.agent(1, -34.604, -58.382, 0, true);
        var shipment = PlanningTestFixtures.shipment(10, 1, -34.605, -58.383, 5, -34.95, -58.95);
        assertEquals("geofence_destination", checker.rejectReason(agent, shipment, POOL).orElseThrow());
    }
}
