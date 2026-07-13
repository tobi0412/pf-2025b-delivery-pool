package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.persistence.PlanningRunSnapshotJpaDao;
import ar.edu.itba.backend.support.nfr.NfrLatencyStats;
import ar.edu.itba.backend.support.nfr.NfrMetricsReporter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.mockito.Mockito.mock;

/**
 * Tiempo del optimizador local (sin red externa). Múltiples iteraciones → p50/p95.
 */
class NfrPlanningBenchmarkTest {

    private static final int WARMUP = 5;
    private static final int ITERATIONS = 40;

    private LocalGreedyPickupDeliveryOptimizer greedy;
    private PlanningBatchRanker ranker;

    @BeforeEach
    void setUp() {
        ranker = new PlanningBatchRanker();
        var refill = new RefillGateEvaluator();
        var post = new PlanningProposalPostProcessor(refill);
        var metrics = new PlanningMetricsService(mock(PlanningRunSnapshotJpaDao.class));
        var pairCheck = new PlanningPairEligibilityChecker(new CashSettlementProperties());
        var matrix = new PlanningReducedCostMatrix(pairCheck, metrics);
        var matching = new LocalBatchMatchingOptimizer(
            ranker, refill, post, matrix, new PlanningGeoClusterer(), metrics
        );
        greedy = new LocalGreedyPickupDeliveryOptimizer(matching);
    }

    @Test
    void measurePlanningAlgorithmLatency() {
        NfrMetricsReporter.section("Optimizador local sin red");
        NfrMetricsReporter.note("entorno=JUnit_in_process estimator=haversine provider=local");

        benchmarkRank("rank_50", 50, 10);
        benchmarkRank("rank_200", 200, 25);
        benchmarkRank("rank_500", 500, 40);

        benchmarkGreedy("greedy_100", 100, 10);
        benchmarkGreedy("greedy_300", 300, 25);
        benchmarkGreedy("greedy_500", 500, 40);
    }

    private void benchmarkRank(String scenario, int shipments, int riders) {
        for (int i = 0; i < WARMUP; i++) {
            timeRank(shipments, riders);
        }
        List<Double> samples = new ArrayList<>(ITERATIONS);
        for (int i = 0; i < ITERATIONS; i++) {
            samples.add(timeRank(shipments, riders));
        }
        NfrLatencyStats.Summary summary = NfrLatencyStats.fromSamplesMs(samples);
        NfrMetricsReporter.metric("planning_algo", scenario, "PlanningBatchRanker", "shipments", shipments, "orders");
        NfrMetricsReporter.metric("planning_algo", scenario, "PlanningBatchRanker", "riders", riders, "riders");
        NfrLatencyStats.reportLatency("planning_algo", scenario, "PlanningBatchRanker", summary);
    }

    private void benchmarkGreedy(String scenario, int shipments, int riders) {
        for (int i = 0; i < WARMUP; i++) {
            timeGreedy(shipments, riders);
        }
        List<Double> samples = new ArrayList<>(ITERATIONS);
        for (int i = 0; i < ITERATIONS; i++) {
            samples.add(timeGreedy(shipments, riders));
        }
        NfrLatencyStats.Summary summary = NfrLatencyStats.fromSamplesMs(samples);
        NfrMetricsReporter.metric("planning_algo", scenario, "LocalGreedyPickupDeliveryOptimizer", "shipments", shipments, "orders");
        NfrMetricsReporter.metric("planning_algo", scenario, "LocalGreedyPickupDeliveryOptimizer", "riders", riders, "riders");
        NfrLatencyStats.reportLatency("planning_algo", scenario, "LocalGreedyPickupDeliveryOptimizer", summary);
    }

    private double timeRank(int shipmentCount, int riderCount) {
        long start = System.nanoTime();
        ranker.buildAssignmentBatch(
            PlanningTestFixtures.shipmentsGrid(shipmentCount, -34.6, -58.38, 0.001),
            PlanningTestFixtures.ridersOnGrid(riderCount, -34.6, -58.38, 0.006),
            PlanningTestFixtures.defaultPolicies(),
            PlanningTestFixtures.BASE_TIME,
            25,
            5
        );
        return NfrLatencyStats.toMillis(start);
    }

    private double timeGreedy(int shipmentCount, int riderCount) {
        long start = System.nanoTime();
        var input = PlanningTestFixtures.input(
            PlanningTestFixtures.ridersOnGrid(riderCount, -34.6, -58.38, 0.006),
            PlanningTestFixtures.shipmentsGrid(shipmentCount, -34.6, -58.38, 0.001),
            25,
            3,
            null
        );
        greedy.optimize(input, PlanningTestFixtures.haversineEstimator());
        return NfrLatencyStats.toMillis(start);
    }
}
