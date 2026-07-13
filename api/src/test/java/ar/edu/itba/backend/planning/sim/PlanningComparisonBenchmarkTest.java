package ar.edu.itba.backend.planning.sim;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

/**
 * Corridas Monte Carlo del simulador → métricas para el informe (stdout SIM_METRIC).
 */
class PlanningComparisonBenchmarkTest {

    private static final int RUNS = 20;
    private static final int[] MODEL_BUSINESS_COUNTS = { 2, 3, 5, 8 };
    private static final int ALGORITHM_BUSINESSES = 5;
    private static final int ALGORITHM_RIDERS = 2;

    private final PlanningDaySimulator simulator = new PlanningDaySimulator();

    @Test
    void runComparisonMatrix() {
        SimMetricsReporter.note("simulator=PlanningDaySimulator runs=" + RUNS + " window=180min lambda=6/h/comercio");

        compareAlgorithms(SimFleetModel.POOL, ALGORITHM_BUSINESSES, ALGORITHM_RIDERS);

        for (int businesses : MODEL_BUSINESS_COUNTS) {
            compareDeploymentModels(businesses);
        }
    }

    private void compareAlgorithms(SimFleetModel model, int businesses, int riders) {
        for (SimAssignmentAlgorithm algo : SimAssignmentAlgorithm.values()) {
            runScenario(model, algo, businesses, riders);
        }
    }

    private void runScenario(SimFleetModel model, SimAssignmentAlgorithm algo, int businesses, int riders) {
        String scenario = model.name() + "_" + algo.name() + "_B" + businesses + "_R" + riders;
        List<PlanningDaySimulatorResult> results = new ArrayList<>(RUNS);

        for (int i = 0; i < RUNS; i++) {
            long seed = 10_000L + businesses * 100L + riders * 17L + algo.ordinal() * 1000L + i;
            var config = PlanningDaySimulatorConfig.lunchPeakDefault(model, algo, businesses, riders, seed);
            results.add(simulator.run(config));
        }

        reportAggregate(scenario, "total_km", SimAggregationStats.mapResults(results, PlanningDaySimulatorResult::totalKm));
        reportAggregate(scenario, "avg_delivery_min", SimAggregationStats.mapResults(results, PlanningDaySimulatorResult::avgDeliveryMinutes));
        reportAggregate(scenario, "avg_wait_business_min", SimAggregationStats.mapResults(results, PlanningDaySimulatorResult::avgWaitAtBusinessMinutes));
        reportAggregate(scenario, "rider_idle_fraction", SimAggregationStats.mapResults(results, PlanningDaySimulatorResult::riderIdleFraction));
        reportAggregate(scenario, "rider_idle_min", SimAggregationStats.mapResults(results, PlanningDaySimulatorResult::avgRiderIdleMinutes));
        reportAggregate(scenario, "delivered_count", SimAggregationStats.mapResults(results, r -> r.deliveredCount()));
        reportAggregate(scenario, "dropped_ready_count", SimAggregationStats.mapResults(results, r -> r.droppedReadyCount()));
        reportAggregate(scenario, "fleet_cost_ars", SimAggregationStats.mapResults(results, PlanningDaySimulatorResult::fleetCostArs));

        SimMetricsReporter.metric("meta", scenario, "businesses", businesses, "count");
        SimMetricsReporter.metric("meta", scenario, "riders", riders, "count");
        SimMetricsReporter.metric("meta", scenario, "runs", RUNS, "count");
    }

    /** Pool cooperativo vs repartidor dedicado con la misma flota (R = B). */
    private void compareDeploymentModels(int businesses) {
        compareModelPair(
            "B" + businesses + "_misma_flota",
            businesses,
            SimAssignmentAlgorithm.LOCAL,
            SimFleetModel.POOL,
            businesses,
            SimFleetModel.DEDICATED,
            businesses
        );
    }

    private void compareModelPair(
        String label,
        int businesses,
        SimAssignmentAlgorithm algo,
        SimFleetModel leftModel,
        int leftRiders,
        SimFleetModel rightModel,
        int rightRiders
    ) {
        List<Double> leftKm = new ArrayList<>(RUNS);
        List<Double> rightKm = new ArrayList<>(RUNS);
        List<Double> leftDelivered = new ArrayList<>(RUNS);
        List<Double> rightDelivered = new ArrayList<>(RUNS);
        List<Double> leftWait = new ArrayList<>(RUNS);
        List<Double> rightWait = new ArrayList<>(RUNS);
        List<Double> leftIdle = new ArrayList<>(RUNS);
        List<Double> rightIdle = new ArrayList<>(RUNS);

        for (int i = 0; i < RUNS; i++) {
            long seed = 100_000L + businesses * 1000L + i;
            var left = simulator.run(PlanningDaySimulatorConfig.lunchPeakDefault(
                leftModel, algo, businesses, leftRiders, seed
            ));
            var right = simulator.run(PlanningDaySimulatorConfig.lunchPeakDefault(
                rightModel, algo, businesses, rightRiders, seed
            ));
            leftKm.add(left.totalKm());
            rightKm.add(right.totalKm());
            leftDelivered.add((double) left.deliveredCount());
            rightDelivered.add((double) right.deliveredCount());
            leftWait.add(left.avgWaitAtBusinessMinutes());
            rightWait.add(right.avgWaitAtBusinessMinutes());
            leftIdle.add(left.avgRiderIdleMinutes());
            rightIdle.add(right.avgRiderIdleMinutes());
        }

        String leftTag = leftModel.name() + "_R" + leftRiders;
        String rightTag = rightModel.name() + "_R" + rightRiders;

        reportModelMetric(label, leftTag + "_km_mean", SimAggregationStats.summarize(leftKm).mean(), "km");
        reportModelMetric(label, rightTag + "_km_mean", SimAggregationStats.summarize(rightKm).mean(), "km");
        reportModelMetric(label, leftTag + "_delivered_mean", SimAggregationStats.summarize(leftDelivered).mean(), "count");
        reportModelMetric(label, rightTag + "_delivered_mean", SimAggregationStats.summarize(rightDelivered).mean(), "count");
        reportModelMetric(label, leftTag + "_wait_min_mean", SimAggregationStats.summarize(leftWait).mean(), "min");
        reportModelMetric(label, rightTag + "_wait_min_mean", SimAggregationStats.summarize(rightWait).mean(), "min");
        reportModelMetric(label, leftTag + "_idle_min_mean", SimAggregationStats.summarize(leftIdle).mean(), "min");
        reportModelMetric(label, rightTag + "_idle_min_mean", SimAggregationStats.summarize(rightIdle).mean(), "min");
    }

    private static void reportAggregate(String scenario, String metric, List<Double> samples) {
        SimAggregationStats.Summary s = SimAggregationStats.summarize(samples);
        SimMetricsReporter.metric("sim", scenario, metric + "_mean", s.mean(), metric.contains("km") ? "km" : metric.contains("ars") ? "ARS" : metric.contains("fraction") ? "ratio" : metric.contains("count") ? "count" : "min");
        SimMetricsReporter.metric("sim", scenario, metric + "_std", s.stdDev(), "std");
    }

    private static void reportModelMetric(String label, String metric, double value, String unit) {
        SimMetricsReporter.metric("model", label, metric, value, unit);
    }
}
