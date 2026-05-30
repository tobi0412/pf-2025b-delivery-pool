package ar.edu.itba.backend.service;

import ar.edu.itba.backend.event.PoolPlanningTriggerEvent;
import ar.edu.itba.backend.model.Order;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.util.Collection;
import java.util.Objects;

@Component
public class PoolPlanningTriggerPublisher {

    private final ApplicationEventPublisher eventPublisher;

    public PoolPlanningTriggerPublisher(ApplicationEventPublisher eventPublisher) {
        this.eventPublisher = eventPublisher;
    }

    public void triggerForPool(long poolId) {
        eventPublisher.publishEvent(new PoolPlanningTriggerEvent(poolId));
    }

    public void triggerForPools(Collection<Long> poolIds) {
        if (poolIds == null) {
            return;
        }
        poolIds.stream().filter(Objects::nonNull).distinct().forEach(this::triggerForPool);
    }

    public void triggerForOrder(Order order) {
        if (order == null || order.getBusiness() == null || order.getBusiness().getPool() == null) {
            return;
        }
        triggerForPool(order.getBusiness().getPool().getId());
    }
}
