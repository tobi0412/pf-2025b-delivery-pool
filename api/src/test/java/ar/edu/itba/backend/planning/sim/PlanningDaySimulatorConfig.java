package ar.edu.itba.backend.planning.sim;

import java.time.LocalDateTime;

public record PlanningDaySimulatorConfig(
    long seed,
    LocalDateTime windowStart,
    int windowMinutes,
    int tickMinutes,
    int replanMinutes,
    int prepMinutes,
    double centerLat,
    double centerLon,
    double businessSpreadKm,
    double deliveryRadiusKm,
    int businessCount,
    int poolRiderCount,
    double ordersPerHourPerBusiness,
    int maxActiveOrdersPerRider,
    int maxBatchSize,
    SimFleetModel fleetModel,
    SimAssignmentAlgorithm algorithm
) {
    public static PlanningDaySimulatorConfig lunchPeakDefault(
        SimFleetModel fleetModel,
        SimAssignmentAlgorithm algorithm,
        int businessCount,
        int poolRiderCount,
        long seed
    ) {
        return new PlanningDaySimulatorConfig(
            seed,
            LocalDateTime.of(2026, 6, 14, 12, 0),
            180,
            1,
            2,
            5,
            -34.6037,
            -58.3816,
            2.5,
            1.5,
            businessCount,
            poolRiderCount,
            6.0,
            2,
            25,
            fleetModel,
            algorithm
        );
    }

    public int riderCount() {
        return fleetModel == SimFleetModel.DEDICATED ? businessCount : poolRiderCount;
    }
}
