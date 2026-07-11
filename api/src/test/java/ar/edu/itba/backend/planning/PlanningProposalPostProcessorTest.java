package ar.edu.itba.backend.planning;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PlanningProposalPostProcessorTest {

    private PlanningProposalPostProcessor processor;

    @BeforeEach
    void setUp() {
        processor = new PlanningProposalPostProcessor(new RefillGateEvaluator());
    }

    @Test
    void emptyRawReturnsEmpty() {
        var input = PlanningTestFixtures.input(List.of(), List.of(), 25, 3, null);
        assertTrue(processor.filter(List.of(), input).isEmpty());
    }

    @Test
    void deduplicatesSameOrderId() {
        var rider = PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true);
        var shipment = PlanningTestFixtures.shipmentNear(10, 1, -34.601, -58.381, 5);
        var input = PlanningTestFixtures.input(List.of(rider), List.of(shipment), 25, 3, null);
        var raw = List.of(
            new PlanningProposal(10, 1),
            new PlanningProposal(10, 1)
        );

        assertEquals(1, processor.filter(raw, input).size());
    }

    @Test
    void dropsProposalWhenRiderAtCapacity() {
        var full = PlanningTestFixtures.agent(1, -34.6, -58.38, 3, true);
        var s1 = PlanningTestFixtures.shipmentNear(1, 1, -34.601, -58.381, 5);
        var s2 = PlanningTestFixtures.shipmentNear(2, 1, -34.602, -58.382, 4);
        var input = PlanningTestFixtures.input(List.of(full), List.of(s1, s2), 25, 3, null);
        var raw = List.of(new PlanningProposal(1, 1), new PlanningProposal(2, 1));

        assertTrue(processor.filter(raw, input).isEmpty());
    }

    @Test
    void rejectsRefillProposalForBusyRiderWithStaleGps() {
        var stale = new PlanningAgentSnapshot(
            1, -34.6, -58.38, -34.6, -58.38, 1, false,
            PlanningTestFixtures.BASE_TIME.minusMinutes(20),
            PlanningTestFixtures.BASE_TIME.minusHours(1),
            0,
            null,
            java.math.BigDecimal.ZERO,
            new java.math.BigDecimal("500000"),
            null
        );
        var shipment = PlanningTestFixtures.shipmentNear(10, 1, -34.601, -58.381, 5);
        var leg = PlanningTestFixtures.assignedLeg(-34.601, -58.381, -34.605, -58.385);
        var input = PlanningTestFixtures.input(
            List.of(stale),
            List.of(shipment),
            25,
            3,
            Map.of(1L, List.of(leg))
        );
        var raw = List.of(new PlanningProposal(10, 1));

        assertTrue(processor.filter(raw, input).isEmpty());
    }

    @Test
    void acceptsSecondOrderWhilePreviousStillAwaitingPickup() {
        var collecting = new PlanningAgentSnapshot(
            1,
            -34.6,
            -58.38,
            -34.6,
            -58.38,
            1,
            true,
            PlanningTestFixtures.BASE_TIME.minusSeconds(5),
            PlanningTestFixtures.BASE_TIME.minusHours(1),
            0,
            null,
            java.math.BigDecimal.ZERO,
            new java.math.BigDecimal("500000"),
            null
        );
        var pendingPickup = PlanningTestFixtures.assignedLeg(-34.601, -58.381, -34.611, -58.391);
        var next = PlanningTestFixtures.shipmentNear(20, 11, -34.603, -58.383, 3);
        var input = PlanningTestFixtures.input(
            List.of(collecting),
            List.of(next),
            25,
            4,
            Map.of(1L, List.of(pendingPickup))
        );

        var accepted = processor.filter(List.of(new PlanningProposal(20, 1)), input);

        assertEquals(1, accepted.size());
        assertEquals(20L, accepted.getFirst().orderId());
    }

    @Test
    void acceptsIdleRiderProposal() {
        var rider = PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true);
        var shipment = PlanningTestFixtures.shipmentNear(10, 1, -34.601, -58.381, 5);
        var input = PlanningTestFixtures.input(List.of(rider), List.of(shipment), 25, 3, null);

        var accepted = processor.filter(List.of(new PlanningProposal(10, 1)), input);

        assertEquals(1, accepted.size());
        assertEquals(10L, accepted.getFirst().orderId());
    }
}
