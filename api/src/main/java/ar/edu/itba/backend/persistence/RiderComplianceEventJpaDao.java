package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.RiderComplianceEvent;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public class RiderComplianceEventJpaDao {

    @PersistenceContext
    private EntityManager em;

    public RiderComplianceEvent save(RiderComplianceEvent event) {
        em.persist(event);
        return event;
    }

    public List<RiderComplianceEvent> findByPoolId(long poolId, Long beforeId, int limit) {
        var query = em.createQuery(
                """
                SELECT e FROM RiderComplianceEvent e
                JOIN FETCH e.rider r
                WHERE e.pool.id = :poolId
                """ + (beforeId != null ? " AND e.id < :beforeId" : "") + """
                 ORDER BY e.occurredAt DESC, e.id DESC
                """,
                RiderComplianceEvent.class
            )
            .setParameter("poolId", poolId)
            .setMaxResults(limit);
        if (beforeId != null) {
            query.setParameter("beforeId", beforeId);
        }
        return query.getResultList();
    }

    /** @deprecated use {@link #findByPoolId(long, Long, int)} with cursor pagination */
    public List<RiderComplianceEvent> findByPoolId(long poolId, int limit) {
        return findByPoolId(poolId, null, limit);
    }

    public List<RiderComplianceEvent> findByRiderId(long riderId, Long beforeId, int limit) {
        var query = em.createQuery(
                """
                SELECT e FROM RiderComplianceEvent e
                JOIN FETCH e.rider r
                WHERE e.rider.id = :riderId
                """ + (beforeId != null ? " AND e.id < :beforeId" : "") + """
                 ORDER BY e.occurredAt DESC, e.id DESC
                """,
                RiderComplianceEvent.class
            )
            .setParameter("riderId", riderId)
            .setMaxResults(limit);
        if (beforeId != null) {
            query.setParameter("beforeId", beforeId);
        }
        return query.getResultList();
    }

    /** @deprecated use {@link #findByRiderId(long, Long, int)} with cursor pagination */
    public List<RiderComplianceEvent> findByRiderId(long riderId, int limit) {
        return findByRiderId(riderId, null, limit);
    }
}
