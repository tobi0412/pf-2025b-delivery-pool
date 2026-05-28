package ar.edu.itba.backend.listener;

import ar.edu.itba.backend.event.PoolPlanningTriggerEvent;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class PoolPlanningTriggerListener {

    private final PlanningProperties planningProperties;
    private final PoolAutoAssignmentService assignmentService;

    public PoolPlanningTriggerListener(
        PlanningProperties planningProperties,
        @Lazy PoolAutoAssignmentService assignmentService
    ) {
        this.planningProperties = planningProperties;
        this.assignmentService = assignmentService;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void afterCommit(PoolPlanningTriggerEvent event) {
        if (!planningProperties.isAutoAssignEnabled()) {
            return;
        }
        assignmentService.assignForPool(event.poolId());
    }
}
