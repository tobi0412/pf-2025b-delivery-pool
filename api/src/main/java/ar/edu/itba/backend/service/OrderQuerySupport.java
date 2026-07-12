package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class OrderQuerySupport {

    private static final int DEFAULT_LIST_LIMIT = 100;

    private final OrderJpaDao orderDao;

    public OrderQuerySupport(OrderJpaDao orderDao) {
        this.orderDao = orderDao;
    }

    public record QueryResult(List<Order> orders, Long total) {}

    public QueryResult query(
        OrderStatus status,
        List<OrderStatus> statuses,
        Long businessId,
        Long riderId,
        AuthUserIds.OrderAccessFilter filter,
        int offset,
        int limit,
        boolean includeTotal
    ) {
        return query(status, statuses, businessId, riderId, filter, offset, limit, includeTotal, null, null, null);
    }

    public QueryResult query(
        OrderStatus status,
        List<OrderStatus> statuses,
        Long businessId,
        Long riderId,
        AuthUserIds.OrderAccessFilter filter,
        int offset,
        int limit,
        boolean includeTotal,
        String searchQuery,
        String sortBy,
        String sortDir
    ) {
        if (filter.actingRiderId() != null) {
            if (filter.actingRiderId() == -1L) {
                return new QueryResult(List.of(), includeTotal ? 0L : null);
            }
            List<Order> orders = orderDao.findForRiderScope(
                status,
                filter.actingRiderId(),
                filter.actingRiderPoolId(),
                offset,
                limit
            );
            return new QueryResult(orders, includeTotal ? 0L : null);
        }
        List<Long> restrict = filter.restrictBusinessIds();
        if (restrict != null) {
            if (restrict.isEmpty()) {
                return new QueryResult(List.of(), includeTotal ? 0L : null);
            }
            Long total = includeTotal
                ? orderDao.countOrders(status, statuses, null, riderId, restrict, searchQuery)
                : null;
            List<Order> orders = orderDao.findAll(
                status, statuses, null, riderId, restrict, offset, limit, searchQuery, sortBy, sortDir
            );
            return new QueryResult(orders, total);
        }
        Long total = includeTotal
            ? orderDao.countOrders(status, statuses, businessId, riderId, null, searchQuery)
            : null;
        List<Order> orders = orderDao.findAll(
            status, statuses, businessId, riderId, null, offset, limit, searchQuery, sortBy, sortDir
        );
        return new QueryResult(orders, total);
    }

    public List<Order> queryList(
        OrderStatus status,
        Long businessId,
        Long riderId,
        AuthUserIds.OrderAccessFilter filter
    ) {
        return query(status, null, businessId, riderId, filter, 0, DEFAULT_LIST_LIMIT, false).orders();
    }
}
