package ar.edu.itba.backend.planning;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RefillGateEvaluatorTest {

    private final RefillGateEvaluator evaluator = new RefillGateEvaluator();

    @Test
    void allowsRefillWhenRiderHasNoActiveOrders() {
        var agent = PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true);
        var candidate = PlanningTestFixtures.shipmentNear(99, 1, -34.601, -58.381, 5);
        assertTrue(evaluator.evaluateRefill(
            PlanningTestFixtures.defaultPolicies(), agent, candidate, List.of(), PlanningTestFixtures.BASE_TIME
        ).isEmpty());
    }

    @Test
    void rejectsRefillWhenGpsStale() {
        var agent = new PlanningAgentSnapshot(
            1, -34.6, -58.38, -34.6, -58.38, 1, false,
            PlanningTestFixtures.BASE_TIME.minusMinutes(5),
            PlanningTestFixtures.BASE_TIME.minusHours(1), 0, null,
            BigDecimal.ZERO, new BigDecimal("500000"), null
        );
        var candidate = PlanningTestFixtures.shipmentNear(99, 1, -34.601, -58.381, 5);
        assertEquals("stale_gps", evaluator.evaluateRefill(
            PlanningTestFixtures.defaultPolicies(), agent, candidate, List.of(), PlanningTestFixtures.BASE_TIME
        ).orElseThrow());
    }

    @Test
    void rejectsRefillWhenMaxChainExceeded() {
        var policies = PlanningTestFixtures.defaultPolicies();
        var agent = new PlanningAgentSnapshot(
            1, -34.6, -58.38, -34.6, -58.38, 1, true,
            PlanningTestFixtures.BASE_TIME.minusMinutes(5),
            PlanningTestFixtures.BASE_TIME.minusHours(1),
            policies.refillMaxChain(), null,
            BigDecimal.ZERO, new BigDecimal("500000"), null
        );
        var candidate = PlanningTestFixtures.shipmentNear(99, 1, -34.601, -58.381, 5);
        assertEquals("refill_max_chain", evaluator.evaluateRefill(
            policies, agent, candidate, List.of(), PlanningTestFixtures.BASE_TIME
        ).orElseThrow());
    }

    @Test
    void rejectsRefillWithinFrequencyCap() {
        var policies = PlanningTestFixtures.defaultPolicies();
        var agent = new PlanningAgentSnapshot(
            1, -34.6, -58.38, -34.6, -58.38, 1, true,
            PlanningTestFixtures.BASE_TIME.minusSeconds(10),
            PlanningTestFixtures.BASE_TIME.minusHours(1), 0, null,
            BigDecimal.ZERO, new BigDecimal("500000"), null
        );
        var candidate = PlanningTestFixtures.shipmentNear(99, 1, -34.601, -58.381, 5);
        assertEquals("refill_frequency_cap", evaluator.evaluateRefill(
            policies, agent, candidate, List.of(), PlanningTestFixtures.BASE_TIME
        ).orElseThrow());
    }

    @Test
    void rejectsAssignmentWhenShiftEndWouldBeExceeded() {
        var policies = PlanningTestFixtures.defaultPolicies();
        var agent = new PlanningAgentSnapshot(
            1, -34.6, -58.38, -34.6, -58.38, 0, true,
            null,
            PlanningTestFixtures.BASE_TIME.minusHours(1),
            0,
            PlanningTestFixtures.BASE_TIME.plusMinutes(5),
            BigDecimal.ZERO, new BigDecimal("500000"), null
        );
        var farCandidate = PlanningTestFixtures.shipment(99, 2, -34.80, -58.60, 5, -34.81, -58.61);
        assertEquals("shift_end_exceeded", evaluator.evaluateAssignment(
            policies, agent, farCandidate, List.of(), PlanningTestFixtures.BASE_TIME
        ).orElseThrow());
    }

    @Test
    void rejectsRefillWhenPickupTooFarFromCorridor() {
        var policies = PlanningTestFixtures.defaultPolicies();
        var agent = PlanningTestFixtures.agent(1, -34.60, -58.38, 1, true);
        var leg = PlanningTestFixtures.assignedLeg(-34.601, -58.381, -34.602, -58.382);
        var farCandidate = PlanningTestFixtures.shipment(99, 2, -34.80, -58.60, 5, -34.81, -58.61);
        assertEquals("detour_perp_or_time", evaluator.evaluateRefill(
            policies, agent, farCandidate, List.of(leg), PlanningTestFixtures.BASE_TIME
        ).orElseThrow());
    }

    @Test
    void acceptsRefillWhenPickupAlongCorridor() {
        var policies = PlanningTestFixtures.defaultPolicies();
        var agent = PlanningTestFixtures.agent(1, -34.60, -58.38, 1, true);
        var leg = PlanningTestFixtures.assignedLeg(-34.601, -58.381, -34.605, -58.385);
        var nearCandidate = PlanningTestFixtures.shipment(99, 2, -34.603, -58.383, 5, -34.604, -58.384);
        assertTrue(evaluator.evaluateRefill(
            policies, agent, nearCandidate, List.of(leg), PlanningTestFixtures.BASE_TIME
        ).isEmpty());
    }

    @Test
    void rejectsRefillWhenInTravelAndPickupOffPath() {
        var policies = PlanningTestFixtures.defaultPolicies();
        var agent = PlanningTestFixtures.agent(1, -34.60, -58.38, 1, true);
        var inTravelLeg = new PlanningActiveLeg(
            false, true, -34.601, -58.381, -34.605, -58.385,
            PlanningTestFixtures.BASE_TIME, 1L
        );
        var farPickup = PlanningTestFixtures.shipment(99, 2, -34.85, -58.65, 5, -34.86, -58.66);
        assertEquals("in_travel_pickup_invalid", evaluator.evaluateRefill(
            policies, agent, farPickup, List.of(inTravelLeg), PlanningTestFixtures.BASE_TIME
        ).orElseThrow());
    }

    @Test
    void acceptsRefillWhenInTravelAndPickupOnPathToDelivery() {
        var policies = PlanningTestFixtures.defaultPolicies();
        var agent = new PlanningAgentSnapshot(
            1, -34.60, -58.38, -34.60, -58.38, 1, true,
            PlanningTestFixtures.BASE_TIME.minusMinutes(10),
            PlanningTestFixtures.BASE_TIME.minusHours(1), 0, null,
            BigDecimal.ZERO, new BigDecimal("500000"), null
        );
        var inTravelLeg = new PlanningActiveLeg(
            false, true, -34.601, -58.381, -34.605, -58.385,
            PlanningTestFixtures.BASE_TIME.minusMinutes(30), 1L
        );
        var onPath = PlanningTestFixtures.shipment(99, 2, -34.601, -58.381, 5, -34.603, -58.383);
        var reject = evaluator.evaluateRefill(
            policies, agent, onPath, List.of(inTravelLeg), PlanningTestFixtures.BASE_TIME
        );
        assertTrue(reject.isEmpty(), () -> "unexpected reject: " + reject.orElse(""));
    }

    @Test
    void rejectsIncompleteActiveGeo() {
        var agent = PlanningTestFixtures.agent(1, -34.6, -58.38, 1, true);
        var leg = new PlanningActiveLeg(
            true, false, -34.601, -58.381, null, null, PlanningTestFixtures.BASE_TIME, 1L
        );
        var candidate = PlanningTestFixtures.shipmentNear(99, 1, -34.602, -58.382, 5);
        assertEquals("incomplete_active_geo", evaluator.evaluateRefill(
            PlanningTestFixtures.defaultPolicies(), agent, candidate, List.of(leg), PlanningTestFixtures.BASE_TIME
        ).orElseThrow());
    }
}
