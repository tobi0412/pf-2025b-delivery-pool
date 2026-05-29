package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.RiderPayout;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class RiderPayoutJpaDao {

    @PersistenceContext
    private EntityManager em;

    public RiderPayout create(RiderPayout payout) {
        em.persist(payout);
        return payout;
    }

    public RiderPayout merge(RiderPayout payout) {
        return em.merge(payout);
    }

    public void flush() {
        em.flush();
    }

    public Optional<RiderPayout> findByLiquidationIdAndRiderId(long liquidationId, long riderId) {
        List<RiderPayout> rows = em.createQuery(
                """
                SELECT p FROM RiderPayout p
                JOIN FETCH p.liquidation l
                JOIN FETCH p.rider r
                WHERE l.id = :liquidationId AND r.id = :riderId
                """,
                RiderPayout.class
            )
            .setParameter("liquidationId", liquidationId)
            .setParameter("riderId", riderId)
            .setMaxResults(1)
            .getResultList();
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    public List<RiderPayout> findByLiquidationId(long liquidationId) {
        return em.createQuery(
                """
                SELECT p FROM RiderPayout p
                JOIN FETCH p.liquidation l
                JOIN FETCH p.rider r
                WHERE l.id = :liquidationId
                ORDER BY r.firstName ASC, r.surname ASC
                """,
                RiderPayout.class
            )
            .setParameter("liquidationId", liquidationId)
            .getResultList();
    }
}
