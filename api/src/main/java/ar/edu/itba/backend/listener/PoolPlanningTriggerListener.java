package ar.edu.itba.backend.listener;

import ar.edu.itba.backend.event.PoolPlanningTriggerEvent;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.service.PoolAssignmentDebouncer;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class PoolPlanningTriggerListener {

    private final PlanningProperties planningProperties;
    private final PoolAssignmentDebouncer debouncer;

    public PoolPlanningTriggerListener(PlanningProperties planningProperties, PoolAssignmentDebouncer debouncer) {
        this.planningProperties = planningProperties;
        this.debouncer = debouncer;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void afterCommit(PoolPlanningTriggerEvent event) {
        if (!planningProperties.isAutoAssignEnabled()) {
            return;
        }
        debouncer.scheduleAssign(event.poolId());
    }
}
