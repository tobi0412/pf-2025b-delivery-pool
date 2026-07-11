package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.persistence.PlanningRunSnapshotJpaDao;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

class PlanningReducedCostMatrixTest {

    private PlanningReducedCostMatrix matrixBuilder;
    private PlanningMetricsService metrics;
    private RefillGateEvaluator refill;

    @BeforeEach
    void setUp() {
        metrics = new PlanningMetricsService(mock(PlanningRunSnapshotJpaDao.class));
        matrixBuilder = new PlanningReducedCostMatrix(new PlanningPairEligibilityChecker(new CashSettlementProperties()), metrics);
        refill = new RefillGateEvaluator();
    }

    @Test
    void appliesSameBusinessDiscountWhenRiderAlreadyHasLegForBusiness() {
        metrics.beginMatrixTracking();
        var shipment = PlanningTestFixtures.shipmentNear(10, 99, -34.601, -58.381, 5);
        var leg = new PlanningActiveLeg(
            true, false, -34.601, -58.381, -34.605, -58.385,
            PlanningTestFixtures.BASE_TIME, 99L
        );
        var agent = new LocalBatchMatchingOptimizer.AgentMut(
            1, -34.60, -58.38, -34.60, -58.38, 0, 0, true,
            null, null, 0, null, BigDecimal.ZERO, new BigDecimal("500000"), null
        );
        var input = PlanningTestFixtures.input(
            List.of(PlanningTestFixtures.agent(1, -34.60, -58.38, 0, true)),
            List.of(shipment),
            5, 3, Map.of(1L, List.of(leg))
        );
        var policies = input.policiesSnapshot();

        var built = matrixBuilder.build(
            List.of(agent),
            List.of(shipment),
            input,
            PlanningTestFixtures.haversineEstimator(),
            policies,
            input.optimizationClock(),
            refill,
            Map.of(1L, List.of(leg)),
            0
        );

        double rawHaversine = haversineOnly(agent, shipment);
        double withoutDiscount = rawHaversine;
        assertTrue(built.costMatrix()[0][0] < withoutDiscount);
        assertEquals(policies.sameBusinessDiscountMeters(), withoutDiscount - built.costMatrix()[0][0], 1.0);
    }

    @Test
    void marksPairInfeasibleForCashLimit() {
        metrics.beginMatrixTracking();
        var agent = new PlanningAgentSnapshot(
            1, -34.60, -58.38, -34.60, -58.38, 0, true,
            null, null, 0, null,
            new BigDecimal("499000"), new BigDecimal("500000"), null
        );
        var shipment = new PlanningShipmentSnapshot(
            10, 1, -34.601, -58.381,
            PlanningTestFixtures.BASE_TIME, null, -34.602, -58.382,
            new BigDecimal("5000"), "CASH"
        );
        var input = PlanningTestFixtures.input(List.of(agent), List.of(shipment), 5, 3, null);
        var mut = new LocalBatchMatchingOptimizer.AgentMut(
            1, -34.60, -58.38, -34.60, -58.38, 0, 0, true,
            null, null, 0, null, agent.currentCashAmount(), agent.cashLimit(), agent.settlementDueBusinessId()
        );

        var built = matrixBuilder.build(
            List.of(mut),
            List.of(shipment),
            input,
            PlanningTestFixtures.haversineEstimator(),
            input.policiesSnapshot(),
            input.optimizationClock(),
            refill,
            Map.of(),
            0
        );

        assertTrue(built.costMatrix()[0][0] >= 1e14);
        assertEquals(1, metrics.drainMatrixReasons().get("cash_limit"));
    }

    @Test
    void usesRoutingEstimatorForDoubtfulCells() {
        metrics.beginMatrixTracking();
        var near = PlanningTestFixtures.agent(1, -34.60, -58.38, 0, true);
        var farShipment = PlanningTestFixtures.shipment(10, 1, -34.90, -58.70, 5, -34.91, -58.71);
        var input = new PlanningOptimizationInput(
            List.of(near),
            List.of(farShipment),
            5,
            10,
            3,
            500,
            3,
            true,
            Map.of(),
            PlanningTestFixtures.BASE_TIME,
            PlanningTestFixtures.defaultPolicies(),
            1L,
            null
        );
        var mut = new LocalBatchMatchingOptimizer.AgentMut(
            1, near.latitude(), near.longitude(), near.gpsLatitude(), near.gpsLongitude(),
            0, 0, true, null, null, 0, null, near.currentCashAmount(), near.cashLimit(), null
        );
        var counting = new CountingTravelCostsEstimator(PlanningTestFixtures.haversineEstimator(), true);

        var built = matrixBuilder.build(
            List.of(mut),
            List.of(farShipment),
            input,
            counting,
            input.policiesSnapshot(),
            input.optimizationClock(),
            refill,
            Map.of(),
            0
        );

        assertTrue(counting.callCount() > 0);
        assertTrue(built.costMatrix()[0][0] < 1e14);
    }

    private static double haversineOnly(LocalBatchMatchingOptimizer.AgentMut agent, PlanningShipmentSnapshot s) {
        return ar.edu.itba.backend.util.GeoUtils.distanceMeters(
            agent.lat(), agent.lon(), s.pickupLatitude(), s.pickupLongitude()
        ) + ar.edu.itba.backend.util.GeoUtils.distanceMeters(
            s.pickupLatitude(), s.pickupLongitude(), s.destinationLatitude(), s.destinationLongitude()
        );
    }
}
