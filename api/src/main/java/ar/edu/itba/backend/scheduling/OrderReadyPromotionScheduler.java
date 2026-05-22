package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.event.PoolPlanningTriggerEvent;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.service.OrderService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Promueve pedidos PENDING → READY cuando vence {@code estimated_ready_time} y dispara planificación.
 */
@Component
public class OrderReadyPromotionScheduler {

    private static final Logger log = LoggerFactory.getLogger(OrderReadyPromotionScheduler.class);

    private final OrderJpaDao orderDao;
    private final OrderService orderService;
    private final ApplicationEventPublisher eventPublisher;

    public OrderReadyPromotionScheduler(
        OrderJpaDao orderDao,
        OrderService orderService,
        ApplicationEventPublisher eventPublisher
    ) {
        this.orderDao = orderDao;
        this.orderService = orderService;
        this.eventPublisher = eventPublisher;
    }

    @Scheduled(fixedDelayString = "${app.orders.ready-promotion.interval-ms:60000}")
    @SchedulerLock(name = "orderReadyPromotion", lockAtMostFor = "2m")
    public void promoteDueOrders() {
        List<Order> due = orderDao.findPendingDueForReadyPromotion(100);
        if (due.isEmpty()) {
            return;
        }
        Set<Long> poolIds = new HashSet<>();
        int promoted = 0;
        for (Order order : due) {
            if (orderService.promoteToReady(order.getId())) {
                promoted++;
                if (order.getBusiness() != null && order.getBusiness().getPool() != null) {
                    poolIds.add(order.getBusiness().getPool().getId());
                }
            }
        }
        for (Long poolId : poolIds) {
            eventPublisher.publishEvent(new PoolPlanningTriggerEvent(poolId));
        }
        if (promoted > 0) {
            log.info("order_ready_promotion promoted={} pools={}", promoted, poolIds.size());
        }
    }
}
