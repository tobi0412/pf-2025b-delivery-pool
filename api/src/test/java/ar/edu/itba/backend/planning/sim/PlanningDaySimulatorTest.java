package ar.edu.itba.backend.planning.sim;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertTrue;

class PlanningDaySimulatorTest {

    @Test
    void poolLocalDeliversOrdersInLunchWindow() {
        var config = PlanningDaySimulatorConfig.lunchPeakDefault(
            SimFleetModel.POOL,
            SimAssignmentAlgorithm.LOCAL,
            3,
            2,
            42L
        );
        PlanningDaySimulatorResult result = new PlanningDaySimulator().run(config);

        assertTrue(result.deliveredCount() > 0, "delivered=" + result.deliveredCount());
        assertTrue(result.totalKm() > 0, "km=" + result.totalKm());
    }

    @Test
    void dedicatedFifoRunsWithoutError() {
        var config = PlanningDaySimulatorConfig.lunchPeakDefault(
            SimFleetModel.DEDICATED,
            SimAssignmentAlgorithm.FIFO,
            3,
            3,
            99L
        );
        PlanningDaySimulatorResult result = new PlanningDaySimulator().run(config);
        assertTrue(result.totalOrders() > 0);
    }
}
