package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class PoolPlanningBackupScheduler {

    private final PlanningProperties props;
    private final PoolAutoAssignmentService poolAutoAssignmentService;

    public PoolPlanningBackupScheduler(PlanningProperties props, PoolAutoAssignmentService poolAutoAssignmentService) {
        this.props = props;
        this.poolAutoAssignmentService = poolAutoAssignmentService;
    }

    @Scheduled(fixedDelayString = "${app.planning.auto-assign-backup-interval-ms:60000}")
    public void backupAssignPoolsWithPendingOrders() {
        if (!props.isAutoAssignEnabled()) {
            return;
        }
        for (Long poolId : poolAutoAssignmentService.poolIdsWithPendingOrders()) {
            poolAutoAssignmentService.assignForPool(poolId);
        }
    }
}
