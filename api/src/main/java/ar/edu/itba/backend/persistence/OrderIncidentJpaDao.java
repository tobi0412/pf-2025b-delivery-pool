package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.OrderIncident;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
public class OrderIncidentJpaDao {

    @PersistenceContext
    private EntityManager em;

    public OrderIncident save(OrderIncident incident) {
        em.persist(incident);
        return incident;
    }

    public Optional<OrderIncident> findById(long id) {
        return Optional.ofNullable(em.find(OrderIncident.class, id));
    }

    public Optional<OrderIncident> findLatestByOrderId(long orderId) {
        List<OrderIncident> list = em.createQuery(
                """
                SELECT i FROM OrderIncident i
                WHERE i.order.id = :orderId
                ORDER BY i.createdAt DESC, i.id DESC
                """,
                OrderIncident.class
            )
            .setParameter("orderId", orderId)
            .setMaxResults(1)
            .getResultList();
        return list.isEmpty() ? Optional.empty() : Optional.of(list.get(0));
    }

    public Map<Long, OrderIncident> findLatestByOrderIds(Collection<Long> orderIds) {
        if (orderIds == null || orderIds.isEmpty()) {
            return Map.of();
        }
        List<OrderIncident> list = em.createQuery(
                """
                SELECT i FROM OrderIncident i
                WHERE i.order.id IN :ids
                ORDER BY i.order.id, i.createdAt DESC, i.id DESC
                """,
                OrderIncident.class
            )
            .setParameter("ids", orderIds)
            .getResultList();
        Map<Long, OrderIncident> latestByOrder = new LinkedHashMap<>();
        for (OrderIncident incident : list) {
            long orderId = incident.getOrder().getId();
            latestByOrder.putIfAbsent(orderId, incident);
        }
        return latestByOrder;
    }

    public boolean existsForOrder(long orderId) {
        Long count = em.createQuery(
                "SELECT COUNT(i) FROM OrderIncident i WHERE i.order.id = :orderId",
                Long.class
            )
            .setParameter("orderId", orderId)
            .getSingleResult();
        return count != null && count > 0;
    }

    public List<OrderIncident> findByPoolId(
        long poolId,
        LocalDateTime from,
        LocalDateTime to,
        Long beforeId,
        int limit
    ) {
        var query = em.createQuery(
                """
                SELECT i FROM OrderIncident i
                JOIN FETCH i.order o
                JOIN FETCH o.business b
                JOIN FETCH i.rider
                WHERE b.pool.id = :poolId
                  AND i.createdAt >= :from
                  AND i.createdAt < :to
                """ + (beforeId != null ? " AND i.id < :beforeId" : "") + """
                 ORDER BY i.createdAt DESC, i.id DESC
                """,
                OrderIncident.class
            )
            .setParameter("poolId", poolId)
            .setParameter("from", from)
            .setParameter("to", to)
            .setMaxResults(limit);
        if (beforeId != null) {
            query.setParameter("beforeId", beforeId);
        }
        return query.getResultList();
    }

    /** @deprecated use {@link #findByPoolId(long, LocalDateTime, LocalDateTime, Long, int)} */
    public List<OrderIncident> findByPoolId(long poolId, LocalDateTime from, LocalDateTime to) {
        return findByPoolId(poolId, from, to, null, 500);
    }
}
