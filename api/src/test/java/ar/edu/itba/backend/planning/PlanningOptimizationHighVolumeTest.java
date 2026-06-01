package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.persistence.PlanningRunSnapshotJpaDao;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

/**
 * Smoke de rendimiento y estabilidad con muchos pedidos/riders (sin red).
 */
class PlanningOptimizationHighVolumeTest {

    private LocalGreedyPickupDeliveryOptimizer greedy;
    private FifoPickupDeliveryOptimizer fifo;

    @BeforeEach
    void setUp() {
        var ranker = new PlanningBatchRanker();
        var refill = new RefillGateEvaluator();
        var post = new PlanningProposalPostProcessor(refill);
        var metrics = new PlanningMetricsService(mock(PlanningRunSnapshotJpaDao.class));
        var pairCheck = new PlanningPairEligibilityChecker(new CashSettlementProperties());
        var matrix = new PlanningReducedCostMatrix(pairCheck, metrics);
        var matching = new LocalBatchMatchingOptimizer(
            ranker, refill, post, matrix, new PlanningGeoClusterer(), metrics
        );
        greedy = new LocalGreedyPickupDeliveryOptimizer(matching);
        fifo = new FifoPickupDeliveryOptimizer(ranker, post);
    }

    @ParameterizedTest
    @CsvSource({
        "100, 10",
        "300, 25",
        "500, 40"
    })
    void greedyHandlesLargePoolWithinTimeBudget(int shipmentCount, int riderCount) {
        long start = System.nanoTime();
        var riders = PlanningTestFixtures.ridersOnGrid(riderCount, -34.6, -58.38, 0.006);
        var shipments = PlanningTestFixtures.shipmentsGrid(shipmentCount, -34.6, -58.38, 0.001);
        var input = PlanningTestFixtures.input(riders, shipments, 25, 3, null);

        var result = greedy.optimize(input, PlanningTestFixtures.haversineEstimator());
        long ms = (System.nanoTime() - start) / 1_000_000;

        assertTrue(result.proposals().size() <= 25);
        assertTrue(ms < 15_000, "greedy " + shipmentCount + "/" + riderCount + " took " + ms + "ms");
    }

    @Test
    void fifoFiveHundredShipmentsFortyRiders() {
        long start = System.nanoTime();
        var input = PlanningTestFixtures.input(
            PlanningTestFixtures.ridersOnGrid(40, -34.6, -58.38, 0.005),
            PlanningTestFixtures.shipmentsGrid(500, -34.6, -58.38, 0.001),
            25,
            3,
            null
        );

        var result = fifo.optimize(input, PlanningTestFixtures.haversineEstimator());
        long ms = (System.nanoTime() - start) / 1_000_000;

        assertTrue(result.proposals().size() <= 25);
        assertTrue(ms < 10_000, "fifo 500/40 took " + ms + "ms");
    }

    @Test
    void batchRankerFiveHundredPendingUnderTwoSeconds() {
        long start = System.nanoTime();
        var batch = new PlanningBatchRanker().buildAssignmentBatch(
            PlanningTestFixtures.shipmentsGrid(500, -34.6, -58.38, 0.001),
            PlanningTestFixtures.ridersOnGrid(40, -34.6, -58.38, 0.005),
            PlanningTestFixtures.defaultPolicies(),
            PlanningTestFixtures.BASE_TIME,
            25,
            5
        );
        long ms = (System.nanoTime() - start) / 1_000_000;

        assertTrue(batch.size() <= 25);
        assertTrue(ms < 2000, "batch rank 500 took " + ms + "ms");
    }
}
