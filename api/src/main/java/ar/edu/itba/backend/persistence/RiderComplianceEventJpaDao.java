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

    public List<RiderComplianceEvent> findByPoolId(long poolId, int limit) {
        return em.createQuery(
                """
                SELECT e FROM RiderComplianceEvent e
                JOIN FETCH e.rider r
                WHERE e.pool.id = :poolId
                ORDER BY e.occurredAt DESC, e.id DESC
                """,
                RiderComplianceEvent.class
            )
            .setParameter("poolId", poolId)
            .setMaxResults(limit)
            .getResultList();
    }

    public List<RiderComplianceEvent> findByRiderId(long riderId, int limit) {
        return em.createQuery(
                """
                SELECT e FROM RiderComplianceEvent e
                JOIN FETCH e.rider r
                WHERE e.rider.id = :riderId
                ORDER BY e.occurredAt DESC, e.id DESC
                """,
                RiderComplianceEvent.class
            )
            .setParameter("riderId", riderId)
            .setMaxResults(limit)
            .getResultList();
    }
}
