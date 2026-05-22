package ar.edu.itba.backend.planning;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GeoapifyStrictProposalValidatorTest {

    private GeoapifyStrictProposalValidator validator;

    @BeforeEach
    void setUp() {
        var refill = new RefillGateEvaluator();
        validator = new GeoapifyStrictProposalValidator(
            new PlanningProposalPostProcessor(refill),
            refill
        );
    }

    @Test
    void dropsProposalsNotInBatch() {
        var rider = PlanningTestFixtures.agent(1, -34.604, -58.382, 0, true);
        var inBatch = PlanningTestFixtures.shipmentNear(10, 1, -34.605, -58.383, 5);
        var outside = PlanningTestFixtures.shipmentNear(99, 1, -34.606, -58.384, 4);
        var input = PlanningTestFixtures.input(
            List.of(rider),
            List.of(inBatch, outside),
            5, 3, null
        );
        var batch = List.of(inBatch);
        var raw = List.of(
            new PlanningProposal(10, 1),
            new PlanningProposal(99, 1)
        );

        var validated = validator.validateAndFilter(raw, batch, input);

        assertEquals(1, validated.size());
        assertEquals(10L, validated.getFirst().orderId());
    }

    @Test
    void dropsProposalWhenRefillWouldFail() {
        var staleBusy = new PlanningAgentSnapshot(
            1, -34.6, -58.38, -34.6, -58.38, 1, false,
            PlanningTestFixtures.BASE_TIME.minusMinutes(5),
            PlanningTestFixtures.BASE_TIME.minusHours(1), 0, null,
            java.math.BigDecimal.ZERO, new java.math.BigDecimal("500000"), null
        );
        var shipment = PlanningTestFixtures.shipmentNear(10, 1, -34.601, -58.381, 5);
        var leg = PlanningTestFixtures.assignedLeg(-34.601, -58.381, -34.605, -58.385);
        var input = PlanningTestFixtures.input(
            List.of(staleBusy),
            List.of(shipment),
            5, 3,
            Map.of(1L, List.of(leg))
        );
        var raw = List.of(new PlanningProposal(10, 1));

        var validated = validator.validateAndFilter(raw, List.of(shipment), input);

        assertTrue(validated.isEmpty());
    }
}
