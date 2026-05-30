package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import org.springframework.stereotype.Component;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Component
public class OrderGeocodingService {

    private final OrderJpaDao orderDao;
    private final GeoapifyGeocodeService geoapifyGeocodeService;
    private final PoolGeoService poolGeoService;
    private final PoolPlanningTriggerPublisher planningTriggerPublisher;
    private final OrderStatusTransitionPolicy statusTransitionPolicy;

    public OrderGeocodingService(
        OrderJpaDao orderDao,
        GeoapifyGeocodeService geoapifyGeocodeService,
        PoolGeoService poolGeoService,
        PoolPlanningTriggerPublisher planningTriggerPublisher,
        OrderStatusTransitionPolicy statusTransitionPolicy
    ) {
        this.orderDao = orderDao;
        this.geoapifyGeocodeService = geoapifyGeocodeService;
        this.poolGeoService = poolGeoService;
        this.planningTriggerPublisher = planningTriggerPublisher;
        this.statusTransitionPolicy = statusTransitionPolicy;
    }

    public void geocodeDestinationIfNeeded(Order order, Business business) {
        if (order.getDestinationLatitude() != null && order.getDestinationLongitude() != null) {
            return;
        }
        String address = order.getDestinationAddress();
        if (address == null || address.isBlank()) {
            return;
        }
        if (!geoapifyGeocodeService.isConfigured()) {
            order.setGeocodeFailed(true);
            return;
        }
        var resolved = geoapifyGeocodeService.geocodeFirstLatLon(address);
        if (resolved.isEmpty()) {
            order.setGeocodeFailed(true);
            return;
        }
        double[] ll = resolved.get();
        if (business.getPool() != null) {
            try {
                poolGeoService.assertCoordinatesInsidePoolGeofence(business.getPool(), ll[0], ll[1]);
            } catch (IllegalArgumentException ex) {
                order.setGeocodeFailed(true);
                return;
            }
        }
        order.setDestinationLatitude(ll[0]);
        order.setDestinationLongitude(ll[1]);
        order.setGeocodeFailed(false);
    }

    public boolean retryGeocodeInternal(Order order) {
        if (order.getDestinationLatitude() != null && order.getDestinationLongitude() != null
            && !Boolean.TRUE.equals(order.getGeocodeFailed())) {
            return false;
        }
        order.setGeocodeFailed(false);
        geocodeDestinationIfNeeded(order, order.getBusiness());
        return OrderStatusTransitionPolicy.isEligibleForPlanning(order);
    }

    public int retryPendingGeocodeCandidates() {
        List<Order> candidates = orderDao.findPendingGeocodeRetryCandidates(50);
        Set<Long> poolIds = new HashSet<>();
        int resolved = 0;
        for (Order order : candidates) {
            if (retryGeocodeInternal(order)) {
                resolved++;
                if (order.getBusiness() != null && order.getBusiness().getPool() != null) {
                    poolIds.add(order.getBusiness().getPool().getId());
                }
            }
        }
        planningTriggerPublisher.triggerForPools(poolIds);
        return resolved;
    }

    public void afterManualRetry(Order order) {
        if (order.getStatus() == OrderStatus.READY
            && order.getBusiness() != null
            && order.getBusiness().getPool() != null
            && OrderStatusTransitionPolicy.isEligibleForPlanning(order)) {
            planningTriggerPublisher.triggerForOrder(order);
        } else if (order.getStatus() == OrderStatus.PENDING) {
            statusTransitionPolicy.maybePromoteToReadyOnCreate(order);
        }
    }
}
