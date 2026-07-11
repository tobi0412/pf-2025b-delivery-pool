package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.persistence.PlanningRunSnapshotJpaDao;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

class LocalGreedyPickupDeliveryOptimizerTest {

    private LocalGreedyPickupDeliveryOptimizer optimizer;

    @BeforeEach
    void setUp() {
        var ranker = new PlanningBatchRanker();
        var refill = new RefillGateEvaluator();
        var metrics = new PlanningMetricsService(mock(PlanningRunSnapshotJpaDao.class));
        var post = new PlanningProposalPostProcessor(refill);
        var pairCheck = new PlanningPairEligibilityChecker(new CashSettlementProperties());
        var matrix = new PlanningReducedCostMatrix(pairCheck, metrics);
        var clusterer = new PlanningGeoClusterer();
        var matching = new LocalBatchMatchingOptimizer(ranker, refill, post, matrix, clusterer, metrics);
        optimizer = new LocalGreedyPickupDeliveryOptimizer(matching);
    }

    @Test
    void emptyAgentsOrShipmentsReturnsEmpty() {
        var estimator = PlanningTestFixtures.haversineEstimator();
        assertTrue(optimizer.optimize(
            PlanningTestFixtures.input(List.of(), List.of(PlanningTestFixtures.shipmentNear(1, 1, -34.6, -58.38, 5)), 25, 3, null),
            estimator
        ).proposals().isEmpty());
        assertTrue(optimizer.optimize(
            PlanningTestFixtures.input(List.of(PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true)), List.of(), 25, 3, null),
            estimator
        ).proposals().isEmpty());
    }

    @Test
    void assignsNearestIdleRider() {
        var near = PlanningTestFixtures.agent(1, -34.601, -58.381, 0, true);
        var far = PlanningTestFixtures.agent(2, -34.70, -58.50, 0, true);
        var shipment = PlanningTestFixtures.shipmentNear(10, 1, -34.602, -58.382, 5);
        var input = PlanningTestFixtures.input(List.of(far, near), List.of(shipment), 25, 3, null);

        var result = optimizer.optimize(input, PlanningTestFixtures.haversineEstimator());

        assertEquals(1, result.proposals().size());
        assertEquals(1L, result.proposals().getFirst().riderId());
    }

    @Test
    void respectsMaxActiveOrdersPerRider() {
        var riders = List.of(PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true));
        var shipments = List.of(
            PlanningTestFixtures.shipmentNear(1, 1, -34.601, -58.381, 10),
            PlanningTestFixtures.shipmentNear(2, 1, -34.602, -58.382, 9),
            PlanningTestFixtures.shipmentNear(3, 1, -34.603, -58.383, 8),
            PlanningTestFixtures.shipmentNear(4, 1, -34.604, -58.384, 7)
        );
        var input = PlanningTestFixtures.input(riders, shipments, 25, 2, null);

        var result = optimizer.optimize(input, PlanningTestFixtures.haversineEstimator());

        assertTrue(result.proposals().size() <= 2);
    }

    @Test
    void idleRiderGetsMultipleOrdersUpToCapInOneRun() {
        var riders = List.of(PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true));
        var shipments = List.of(
            PlanningTestFixtures.shipmentNear(1, 10, -34.601, -58.381, 10),
            PlanningTestFixtures.shipmentNear(2, 11, -34.602, -58.382, 9)
        );
        var input = PlanningTestFixtures.input(riders, shipments, 25, 2, null);

        var result = optimizer.optimize(input, PlanningTestFixtures.haversineEstimator());

        assertEquals(2, result.proposals().size());
        assertTrue(result.proposals().stream().allMatch(p -> p.riderId() == 1L));
    }

    @Test
    void riderWithPickupPendingGetsSecondOrderDespiteRecentAssignment() {
        // Corrida sucesiva: ya tiene 1 ASSIGNED sin retirar; el frequency cap no debe bloquear el 2º.
        var busyCollecting = new PlanningAgentSnapshot(
            1,
            -34.6,
            -58.38,
            -34.6,
            -58.38,
            1,
            true,
            PlanningTestFixtures.BASE_TIME.minusSeconds(10),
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
            List.of(busyCollecting),
            List.of(next),
            25,
            4,
            Map.of(1L, List.of(pendingPickup))
        );

        var result = optimizer.optimize(input, PlanningTestFixtures.haversineEstimator());

        assertEquals(1, result.proposals().size());
        assertEquals(20L, result.proposals().getFirst().orderId());
        assertEquals(1L, result.proposals().getFirst().riderId());
    }

    @Test
    void routingBudgetStopsFurtherAssignments() {
        var riders = PlanningTestFixtures.ridersOnGrid(5, -34.6, -58.38, 0.01);
        var shipments = PlanningTestFixtures.shipmentsGrid(30, -34.6, -58.38, 0.002);
        var input = new PlanningOptimizationInput(
            riders,
            shipments,
            25,
            5,
            3,
            2000,
            3,
            true,
            Map.of(),
            PlanningTestFixtures.BASE_TIME,
            PlanningTestFixtures.defaultPolicies(),
            1L,
            null
        );
        var counting = new CountingTravelCostsEstimator(PlanningTestFixtures.haversineEstimator(), true);

        var result = optimizer.optimize(input, counting);

        assertTrue(
            result.stats().routingCallsUsed() <= input.maxRoutingCalls(),
            "routingCallsUsed=" + result.stats().routingCallsUsed()
        );
        assertTrue(
            result.proposals().size() < shipments.size(),
            "proposals=" + result.proposals().size()
        );
    }

    @Test
    void skipsRefillWhenGpsStale() {
        var staleBusy = new PlanningAgentSnapshot(
            1, -34.6, -58.38, -34.6, -58.38, 1, false,
            PlanningTestFixtures.BASE_TIME.minusMinutes(30),
            PlanningTestFixtures.BASE_TIME.minusHours(1),
            0,
            null,
            java.math.BigDecimal.ZERO,
            new java.math.BigDecimal("500000"),
            null
        );
        var idle = PlanningTestFixtures.agent(2, -34.601, -58.381, 0, true);
        var shipment = PlanningTestFixtures.shipmentNear(10, 1, -34.602, -58.382, 5);
        var input = PlanningTestFixtures.input(List.of(staleBusy, idle), List.of(shipment), 25, 3, null);

        var result = optimizer.optimize(input, PlanningTestFixtures.haversineEstimator());

        assertEquals(1, result.proposals().size());
        assertEquals(2L, result.proposals().getFirst().riderId());
    }

    @Test
    void noDuplicateOrderIdsInOutput() {
        var riders = PlanningTestFixtures.ridersOnGrid(10, -34.6, -58.38, 0.008);
        var shipments = PlanningTestFixtures.shipmentsGrid(40, -34.6, -58.38, 0.002);
        var input = PlanningTestFixtures.input(riders, shipments, 25, 3, null);

        var result = optimizer.optimize(input, PlanningTestFixtures.haversineEstimator());
        long distinct = result.proposals().stream().map(PlanningProposal::orderId).distinct().count();

        assertEquals(distinct, result.proposals().size());
    }
}
