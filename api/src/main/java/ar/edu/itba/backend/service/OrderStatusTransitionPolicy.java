package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.time.EstimatedReadyTimeUtc;
import org.springframework.stereotype.Component;

@Component
public class OrderStatusTransitionPolicy {

    private final PoolPlanningTriggerPublisher planningTriggerPublisher;

    public OrderStatusTransitionPolicy(PoolPlanningTriggerPublisher planningTriggerPublisher) {
        this.planningTriggerPublisher = planningTriggerPublisher;
    }

    public static boolean isEligibleForPlanning(Order order) {
        return order.getDestinationLatitude() != null
            && order.getDestinationLongitude() != null
            && !Boolean.TRUE.equals(order.getGeocodeFailed());
    }

    public void promoteToReady(Order order) {
        order.setStatus(OrderStatus.READY);
        Business business = order.getBusiness();
        if (business != null && business.getPool() != null && isEligibleForPlanning(order)) {
            planningTriggerPublisher.triggerForPool(business.getPool().getId());
        }
    }

    public void maybePromoteToReadyOnCreate(Order order) {
        if (EstimatedReadyTimeUtc.isDue(order.getEstimatedReadyTime()) && isEligibleForPlanning(order)) {
            promoteToReady(order);
        }
    }
}
