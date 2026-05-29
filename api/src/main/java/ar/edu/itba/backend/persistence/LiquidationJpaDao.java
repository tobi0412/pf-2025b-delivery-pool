package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.Liquidation;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import ar.edu.itba.backend.model.LiquidationStatus;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public class LiquidationJpaDao {

    @PersistenceContext
    private EntityManager em;

    public Liquidation create(Liquidation liquidation) {
        em.persist(liquidation);
        return liquidation;
    }

    public Optional<Liquidation> findById(long id) {
        return Optional.ofNullable(em.find(Liquidation.class, id));
    }

    public Liquidation merge(Liquidation liquidation) {
        return em.merge(liquidation);
    }

    public List<Liquidation> findByPoolId(long poolId, int limit) {
        return em.createQuery(
                "SELECT l FROM Liquidation l WHERE l.pool.id = :pid ORDER BY l.periodStart DESC",
                Liquidation.class
            )
            .setParameter("pid", poolId)
            .setMaxResults(limit)
            .getResultList();
    }

    public boolean existsClosedOverlappingPeriod(long poolId, LocalDateTime periodStart, LocalDateTime periodEnd) {
        Long count = em.createQuery(
                """
                SELECT COUNT(l) FROM Liquidation l
                WHERE l.pool.id = :pid
                  AND l.status = :closed
                  AND l.periodStart <= :periodEnd
                  AND l.periodEnd >= :periodStart
                """,
                Long.class
            )
            .setParameter("pid", poolId)
            .setParameter("closed", LiquidationStatus.CLOSED)
            .setParameter("periodStart", periodStart)
            .setParameter("periodEnd", periodEnd)
            .getSingleResult();
        return count != null && count > 0;
    }

    public Optional<Liquidation> findOpenOverlappingPeriod(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        List<Liquidation> matches = em.createQuery(
                """
                SELECT l FROM Liquidation l
                WHERE l.pool.id = :pid
                  AND l.status = :open
                  AND l.periodStart <= :periodEnd
                  AND l.periodEnd >= :periodStart
                ORDER BY l.periodStart DESC
                """,
                Liquidation.class
            )
            .setParameter("pid", poolId)
            .setParameter("open", LiquidationStatus.OPEN)
            .setParameter("periodStart", periodStart)
            .setParameter("periodEnd", periodEnd)
            .setMaxResults(1)
            .getResultList();
        return matches.isEmpty() ? Optional.empty() : Optional.of(matches.getFirst());
    }

    public Optional<Liquidation> findOpenForPool(long poolId) {
        List<Liquidation> matches = em.createQuery(
                """
                SELECT l FROM Liquidation l
                WHERE l.pool.id = :pid
                  AND l.status = :open
                ORDER BY l.periodStart DESC
                """,
                Liquidation.class
            )
            .setParameter("pid", poolId)
            .setParameter("open", LiquidationStatus.OPEN)
            .setMaxResults(1)
            .getResultList();
        return matches.isEmpty() ? Optional.empty() : Optional.of(matches.getFirst());
    }

    public List<Liquidation> findOpenEndingBefore(long poolId, LocalDateTime cutoff) {
        return em.createQuery(
                """
                SELECT l FROM Liquidation l
                WHERE l.pool.id = :pid
                  AND l.status = :open
                  AND l.periodEnd < :cutoff
                ORDER BY l.periodStart ASC
                """,
                Liquidation.class
            )
            .setParameter("pid", poolId)
            .setParameter("open", LiquidationStatus.OPEN)
            .setParameter("cutoff", cutoff)
            .getResultList();
    }
}
