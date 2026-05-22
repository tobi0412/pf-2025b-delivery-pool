package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.service.OrderReassignService;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class PoolPlanningBackupScheduler {

    private final PlanningProperties props;
    private final PoolAutoAssignmentService poolAutoAssignmentService;
    private final OrderReassignService orderReassignService;
    private final OrderService orderService;

    public PoolPlanningBackupScheduler(
        PlanningProperties props,
        PoolAutoAssignmentService poolAutoAssignmentService,
        OrderReassignService orderReassignService,
        OrderService orderService
    ) {
        this.props = props;
        this.poolAutoAssignmentService = poolAutoAssignmentService;
        this.orderReassignService = orderReassignService;
        this.orderService = orderService;
    }

    @Scheduled(fixedDelayString = "${app.planning.auto-assign-backup-interval-ms:60000}")
    @SchedulerLock(name = "poolPlanningBackup", lockAtMostFor = "5m")
    public void backupAssignPoolsWithPendingOrders() {
        if (!props.isAutoAssignEnabled()) {
            return;
        }
        orderService.retryPendingGeocodeCandidates();
        orderReassignService.reassignAllStaleAssigned();
        for (Long poolId : poolAutoAssignmentService.poolIdsWithReadyOrders()) {
            poolAutoAssignmentService.assignForPool(poolId);
        }
    }
}
