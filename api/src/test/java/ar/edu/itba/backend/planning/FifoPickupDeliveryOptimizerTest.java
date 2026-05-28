package ar.edu.itba.backend.planning;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class FifoPickupDeliveryOptimizerTest {

    private FifoPickupDeliveryOptimizer optimizer;

    @BeforeEach
    void setUp() {
        var refill = new RefillGateEvaluator();
        optimizer = new FifoPickupDeliveryOptimizer(new PlanningBatchRanker(), new PlanningProposalPostProcessor(refill));
    }

    @Test
    void emptyInputReturnsEmpty() {
        var input = PlanningTestFixtures.input(List.of(), List.of(), 25, 3, null);
        assertTrue(optimizer.optimize(input, PlanningTestFixtures.haversineEstimator()).proposals().isEmpty());
    }

    @Test
    void assignsToLowestLoadRider() {
        var busy = PlanningTestFixtures.agent(1, -34.6, -58.38, 2, true);
        var idle = PlanningTestFixtures.agent(2, -34.6, -58.38, 0, true);
        var shipment = PlanningTestFixtures.shipmentNear(10, 1, -34.601, -58.381, 5);
        var input = PlanningTestFixtures.input(List.of(busy, idle), List.of(shipment), 25, 3, null);

        var result = optimizer.optimize(input, PlanningTestFixtures.haversineEstimator());

        assertEquals(1, result.proposals().size());
        assertEquals(2L, result.proposals().getFirst().riderId());
    }

    @Test
    void respectsCapacityAcrossBatch() {
        var riders = List.of(
            PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true),
            PlanningTestFixtures.agent(2, -34.61, -58.39, 0, true)
        );
        var shipments = List.of(
            PlanningTestFixtures.shipmentNear(1, 1, -34.601, -58.381, 30),
            PlanningTestFixtures.shipmentNear(2, 1, -34.602, -58.382, 29),
            PlanningTestFixtures.shipmentNear(3, 1, -34.603, -58.383, 28),
            PlanningTestFixtures.shipmentNear(4, 1, -34.604, -58.384, 27),
            PlanningTestFixtures.shipmentNear(5, 1, -34.605, -58.385, 26)
        );
        var input = PlanningTestFixtures.input(riders, shipments, 25, 2, null);

        var result = optimizer.optimize(input, PlanningTestFixtures.haversineEstimator());
        var perRider = PlanningTestFixtures.proposalsPerRider(result.proposals());

        assertTrue(result.proposals().size() <= 4);
        perRider.values().forEach(count -> assertTrue(count <= 2));
    }
}
