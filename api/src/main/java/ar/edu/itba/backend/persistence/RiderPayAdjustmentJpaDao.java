package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.RiderPayAdjustmentCode;
import ar.edu.itba.backend.model.RiderPayAdjustment;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public class RiderPayAdjustmentJpaDao {

    @PersistenceContext
    private EntityManager em;

    public RiderPayAdjustment save(RiderPayAdjustment adjustment) {
        em.persist(adjustment);
        return adjustment;
    }

    public Optional<RiderPayAdjustment> findById(long id) {
        return Optional.ofNullable(em.find(RiderPayAdjustment.class, id));
    }

    public List<RiderPayAdjustment> findForPoolInPeriod(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        return em.createQuery(
                """
                SELECT a FROM RiderPayAdjustment a
                JOIN FETCH a.rider r
                LEFT JOIN FETCH a.order o
                WHERE r.pool.id = :poolId
                  AND a.createdAt >= :periodStart
                  AND a.createdAt <= :periodEnd
                ORDER BY a.createdAt, a.id
                """,
                RiderPayAdjustment.class
            )
            .setParameter("poolId", poolId)
            .setParameter("periodStart", periodStart)
            .setParameter("periodEnd", periodEnd)
            .getResultList();
    }

    public List<RiderPayAdjustment> findByLiquidationId(long liquidationId) {
        return em.createQuery(
                """
                SELECT a FROM RiderPayAdjustment a
                JOIN FETCH a.rider r
                LEFT JOIN FETCH a.order o
                WHERE a.liquidation.id = :liquidationId
                ORDER BY a.createdAt, a.id
                """,
                RiderPayAdjustment.class
            )
            .setParameter("liquidationId", liquidationId)
            .getResultList();
    }

    public boolean existsByRiderCodeAndBookingReference(
        long riderId,
        RiderPayAdjustmentCode code,
        String notesContains
    ) {
        Long count = em.createQuery(
                """
                SELECT COUNT(a) FROM RiderPayAdjustment a
                WHERE a.rider.id = :riderId
                  AND a.code = :code
                  AND a.notes LIKE :notesPattern
                """,
                Long.class
            )
            .setParameter("riderId", riderId)
            .setParameter("code", code)
            .setParameter("notesPattern", "%" + notesContains + "%")
            .getSingleResult();
        return count != null && count > 0;
    }
}
