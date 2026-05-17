package ar.edu.itba.backend.service;

import ar.edu.itba.backend.planning.config.PlanningProperties;
import jakarta.annotation.PreDestroy;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

@Component
public class PoolAssignmentDebouncer {

    private final PlanningProperties planningProperties;
    private final PoolAutoAssignmentService assignmentService;
    private final ScheduledExecutorService scheduler = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "pool-planning-debounce");
        t.setDaemon(true);
        return t;
    });
    private final ConcurrentHashMap<Long, ScheduledFuture<?>> pending = new ConcurrentHashMap<>();

    public PoolAssignmentDebouncer(PlanningProperties planningProperties, @Lazy PoolAutoAssignmentService assignmentService) {
        this.planningProperties = planningProperties;
        this.assignmentService = assignmentService;
    }

    public void scheduleAssign(long poolId) {
        if (!planningProperties.isAutoAssignEnabled()) {
            return;
        }
        long delayMs = Math.max(0L, planningProperties.getAutoAssignDebounceMs());
        pending.compute(poolId, (id, prev) -> {
            if (prev != null) {
                prev.cancel(false);
            }
            return scheduler.schedule(() -> {
                try {
                    assignmentService.assignForPool(id);
                } finally {
                    pending.remove(id);
                }
            }, delayMs, TimeUnit.MILLISECONDS);
        });
    }

    @PreDestroy
    void shutdown() {
        scheduler.shutdown();
    }
}
