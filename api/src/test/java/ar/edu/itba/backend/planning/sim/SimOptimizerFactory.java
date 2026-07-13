package ar.edu.itba.backend.planning.sim;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.planning.FifoPickupDeliveryOptimizer;
import ar.edu.itba.backend.planning.LocalBatchMatchingOptimizer;
import ar.edu.itba.backend.planning.LocalGreedyPickupDeliveryOptimizer;
import ar.edu.itba.backend.planning.PlanningBatchRanker;
import ar.edu.itba.backend.planning.PlanningGeoClusterer;
import ar.edu.itba.backend.planning.PlanningMetricsService;
import ar.edu.itba.backend.planning.PlanningOptimizationInput;
import ar.edu.itba.backend.planning.PlanningPairEligibilityChecker;
import ar.edu.itba.backend.planning.PlanningProposalPostProcessor;
import ar.edu.itba.backend.planning.PlanningReducedCostMatrix;
import ar.edu.itba.backend.planning.PlanningResult;
import ar.edu.itba.backend.planning.RefillGateEvaluator;
import ar.edu.itba.backend.planning.TravelCostsEstimator;

import static org.mockito.Mockito.mock;

public final class SimOptimizerFactory {

    private final LocalGreedyPickupDeliveryOptimizer local;
    private final FifoPickupDeliveryOptimizer fifo;
    private final NearestNeighborPickupDeliveryOptimizer nearest;
    private final RoundRobinPickupDeliveryOptimizer roundRobin;
    private final RandomPickupDeliveryOptimizer random;
    private final ScoreFifoPickupDeliveryOptimizer scoreFifo;

    public SimOptimizerFactory() {
        var ranker = new PlanningBatchRanker();
        var refill = new RefillGateEvaluator();
        var post = new PlanningProposalPostProcessor(refill);
        var metrics = new PlanningMetricsService(mock(ar.edu.itba.backend.persistence.PlanningRunSnapshotJpaDao.class));
        var pairCheck = new PlanningPairEligibilityChecker(new CashSettlementProperties());
        var matrix = new PlanningReducedCostMatrix(pairCheck, metrics);
        var matching = new LocalBatchMatchingOptimizer(
            ranker, refill, post, matrix, new PlanningGeoClusterer(), metrics
        );
        local = new LocalGreedyPickupDeliveryOptimizer(matching);
        fifo = new FifoPickupDeliveryOptimizer(ranker, post);
        nearest = new NearestNeighborPickupDeliveryOptimizer();
        roundRobin = new RoundRobinPickupDeliveryOptimizer();
        random = new RandomPickupDeliveryOptimizer();
        scoreFifo = new ScoreFifoPickupDeliveryOptimizer();
    }

    public PlanningResult optimize(
        SimAssignmentAlgorithm algorithm,
        PlanningOptimizationInput input,
        TravelCostsEstimator estimator
    ) {
        return switch (algorithm) {
            case LOCAL -> local.optimize(input, estimator);
            case FIFO -> fifo.optimize(input, estimator);
            case SCORE_FIFO -> scoreFifo.optimize(input, estimator);
            case NEAREST -> nearest.optimize(input, estimator);
            case ROUND_ROBIN -> roundRobin.optimize(input, estimator);
            case RANDOM -> random.optimize(input, estimator);
        };
    }
}
