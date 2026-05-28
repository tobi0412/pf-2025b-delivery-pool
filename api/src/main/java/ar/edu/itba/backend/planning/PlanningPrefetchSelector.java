package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Prefetch inteligente: FIFO + urgentes por {@code estimatedReadyTime} + antigüedad extrema (§13.2).
 */
@Component
public class PlanningPrefetchSelector {

    private final OrderJpaDao orderDao;
    private final PlanningProperties props;

    public PlanningPrefetchSelector(OrderJpaDao orderDao, PlanningProperties props) {
        this.orderDao = orderDao;
        this.props = props;
    }

    public List<Order> selectReadyOrders(long poolId, int fetchLimit, LocalDateTime now) {
        if (fetchLimit <= 0) {
            return List.of();
        }
        int scanCap = (int) Math.min(
            orderDao.countReadyByPoolId(poolId),
            (long) fetchLimit + props.getPlannerPrefetchBurstMax() + props.getPrefetchUrgentSlots() * 2L
        );
        if (scanCap <= 0) {
            return List.of();
        }
        List<Order> scanned = orderDao.findReadyByPoolId(poolId, (int) scanCap);

        Set<Long> seen = new LinkedHashSet<>();
        List<Order> merged = new ArrayList<>();

        for (Order o : scanned) {
            if (seen.add(o.getId())) {
                merged.add(o);
            }
        }

        int urgentSlots = props.getPrefetchUrgentSlots();
        List<Order> overdue = scanned.stream()
            .filter(o -> isReadyOverdue(o, now))
            .sorted(Comparator.comparing(Order::getEstimatedReadyTime))
            .limit(urgentSlots)
            .toList();
        for (Order o : overdue) {
            if (seen.add(o.getId())) {
                merged.add(o);
            }
        }

        int starvationSlots = props.getPrefetchStarvationSlots();
        List<Order> starved = scanned.stream()
            .filter(o -> Duration.between(o.getCreationDate(), now).toMinutes() > props.getStarvationMinutes())
            .sorted(Comparator.comparing(Order::getCreationDate))
            .limit(starvationSlots)
            .toList();
        for (Order o : starved) {
            if (seen.add(o.getId())) {
                merged.add(o);
            }
        }

        merged.sort(Comparator.comparing(Order::getCreationDate));
        if (merged.size() > fetchLimit) {
            return new ArrayList<>(merged.subList(0, fetchLimit));
        }
        return merged;
    }

    private static boolean isReadyOverdue(Order o, LocalDateTime now) {
        return o.getEstimatedReadyTime() != null && !now.isBefore(o.getEstimatedReadyTime());
    }
}
