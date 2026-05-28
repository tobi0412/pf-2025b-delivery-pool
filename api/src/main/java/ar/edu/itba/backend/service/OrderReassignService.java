package ar.edu.itba.backend.service;

import ar.edu.itba.backend.event.PoolPlanningTriggerEvent;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.persistence.OrderIncidentJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
@Transactional
public class OrderReassignService {

    private static final Logger log = LoggerFactory.getLogger(OrderReassignService.class);
    static final String REASSIGN_REASON_ASSIGNED_STALE = "ASSIGNED_STALE";
    static final String REASSIGN_REASON_SETTLEMENT_GRACE = "SETTLEMENT_GRACE";

    private final OrderJpaDao orderDao;
    private final OrderIncidentJpaDao incidentDao;
    private final PlanningProperties planningProperties;
    private final PoolAuthorization poolAuthorization;
    private final ApplicationEventPublisher eventPublisher;
    private final HonorarioAdjustmentService honorarioAdjustmentService;
    private final RiderComplianceService complianceService;

    public OrderReassignService(
        OrderJpaDao orderDao,
        OrderIncidentJpaDao incidentDao,
        PlanningProperties planningProperties,
        PoolAuthorization poolAuthorization,
        ApplicationEventPublisher eventPublisher,
        HonorarioAdjustmentService honorarioAdjustmentService,
        RiderComplianceService complianceService
    ) {
        this.orderDao = orderDao;
        this.incidentDao = incidentDao;
        this.planningProperties = planningProperties;
        this.poolAuthorization = poolAuthorization;
        this.eventPublisher = eventPublisher;
        this.honorarioAdjustmentService = honorarioAdjustmentService;
        this.complianceService = complianceService;
    }

    public int reassignAllStaleAssigned() {
        LocalDateTime cutoff = LocalDateTime.now()
            .minusMinutes(planningProperties.getAssignedStaleMinutes());
        List<Order> stale = orderDao.findStaleAssigned(cutoff);
        Set<Long> poolIds = new HashSet<>();
        int count = 0;
        for (Order order : stale) {
            if (reassignToPending(order, REASSIGN_REASON_ASSIGNED_STALE)) {
                count++;
                if (order.getBusiness() != null && order.getBusiness().getPool() != null) {
                    poolIds.add(order.getBusiness().getPool().getId());
                }
            }
        }
        for (Long poolId : poolIds) {
            eventPublisher.publishEvent(new PoolPlanningTriggerEvent(poolId));
        }
        return count;
    }

    public Order reassignOrder(long orderId, Authentication authentication) {
        Order order = orderDao.findById(orderId).orElseThrow(NotFoundException::new);
        assertCanReassign(order, authentication);
        if (order.getStatus() != OrderStatus.ASSIGNED) {
            throw new IllegalArgumentException("Solo se puede reasignar pedidos en estado ASSIGNED");
        }
        reassignToPending(order, REASSIGN_REASON_ASSIGNED_STALE);
        if (order.getBusiness() != null && order.getBusiness().getPool() != null) {
            eventPublisher.publishEvent(
                new PoolPlanningTriggerEvent(order.getBusiness().getPool().getId())
            );
        }
        return order;
    }

    public int reassignCashOrdersForRider(Rider rider, String reason) {
        if (rider == null || rider.getId() == null) {
            return 0;
        }
        List<Order> orders = orderDao.findAssignedCashOrdersWithoutPickupForRider(rider.getId());
        Set<Long> poolIds = new HashSet<>();
        int count = 0;
        for (Order order : orders) {
            if (reassignToPending(order, reason)) {
                count++;
                if (order.getBusiness() != null && order.getBusiness().getPool() != null) {
                    poolIds.add(order.getBusiness().getPool().getId());
                }
            }
        }
        for (Long poolId : poolIds) {
            eventPublisher.publishEvent(new PoolPlanningTriggerEvent(poolId));
        }
        return count;
    }

    private boolean reassignToPending(Order order, String reason) {
        if (order.getStatus() != OrderStatus.ASSIGNED) {
            return false;
        }
        Rider previousRider = order.getRider();
        log.info(
            "reassign_reason={} order_id={} previous_rider_id={}",
            reason,
            order.getId(),
            previousRider != null ? previousRider.getId() : null
        );
        order.setRider(null);
        order.setStatus(OrderStatus.READY);
        order.setAssignedDate(null);

        if (previousRider != null
            && REASSIGN_REASON_ASSIGNED_STALE.equals(reason)
            && !incidentDao.existsForOrder(order.getId())) {
            Pool pool = order.getBusiness() != null ? order.getBusiness().getPool() : null;
            if (pool != null) {
                complianceService.recordOrderAbandoned(previousRider, pool, order);
                honorarioAdjustmentService.recordOrderAbandoned(previousRider, pool, order);
            }
        }
        return true;
    }

    private void assertCanReassign(Order order, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new NotFoundException();
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        if (order.getBusiness() != null && order.getBusiness().getPool() != null
            && poolAuthorization.canUpdatePool(authentication, order.getBusiness().getPool().getId())) {
            return;
        }
        throw new NotFoundException();
    }
}
