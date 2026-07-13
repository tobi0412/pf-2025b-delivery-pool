package ar.edu.itba.backend.planning.sim;

public record PlanningDaySimulatorResult(
    double totalKm,
    double avgDeliveryMinutes,
    double avgWaitAtBusinessMinutes,
    double riderIdleFraction,
    /** Minutos promedio ociosos por rider en la ventana (= fracción × duración del turno). */
    double avgRiderIdleMinutes,
    int deliveredCount,
    int droppedReadyCount,
    int totalOrders,
    double fleetCostArs,
    int businessCount,
    int riderCount,
    SimFleetModel fleetModel,
    SimAssignmentAlgorithm algorithm,
    long seed
) {}
