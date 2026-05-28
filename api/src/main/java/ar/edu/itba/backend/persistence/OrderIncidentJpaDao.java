package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.OrderIncident;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public class OrderIncidentJpaDao {

    @PersistenceContext
    private EntityManager em;

    public OrderIncident save(OrderIncident incident) {
        em.persist(incident);
        return incident;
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

    public List<OrderIncident> findByPoolId(long poolId, LocalDateTime from, LocalDateTime to) {
        return em.createQuery(
                """
                SELECT i FROM OrderIncident i
                JOIN FETCH i.order o
                JOIN FETCH o.business b
                JOIN FETCH i.rider
                WHERE b.pool.id = :poolId
                  AND i.createdAt >= :from
                  AND i.createdAt < :to
                ORDER BY i.createdAt DESC
                """,
                OrderIncident.class
            )
            .setParameter("poolId", poolId)
            .setParameter("from", from)
            .setParameter("to", to)
            .getResultList();
    }
}
