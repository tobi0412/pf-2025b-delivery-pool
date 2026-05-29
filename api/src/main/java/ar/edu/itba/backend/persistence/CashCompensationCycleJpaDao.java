package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.CashCompensationCycle;
import ar.edu.itba.backend.model.CashCompensationCycleStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public class CashCompensationCycleJpaDao {

    @PersistenceContext
    private EntityManager em;

    public CashCompensationCycle create(CashCompensationCycle cycle) {
        em.persist(cycle);
        return cycle;
    }

    public CashCompensationCycle merge(CashCompensationCycle cycle) {
        return em.merge(cycle);
    }

    public Optional<CashCompensationCycle> findById(long id) {
        return Optional.ofNullable(em.find(CashCompensationCycle.class, id));
    }

    public Optional<CashCompensationCycle> findByPoolIdAndPeriodEnd(long poolId, LocalDateTime periodEnd) {
        List<CashCompensationCycle> rows = em.createQuery(
                """
                SELECT c FROM CashCompensationCycle c
                WHERE c.pool.id = :pid AND c.periodEnd = :periodEnd
                """,
                CashCompensationCycle.class
            )
            .setParameter("pid", poolId)
            .setParameter("periodEnd", periodEnd)
            .setMaxResults(1)
            .getResultList();
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    public Optional<CashCompensationCycle> findLatestByPoolId(long poolId) {
        List<CashCompensationCycle> rows = em.createQuery(
                """
                SELECT c FROM CashCompensationCycle c
                WHERE c.pool.id = :pid
                ORDER BY c.periodEnd DESC
                """,
                CashCompensationCycle.class
            )
            .setParameter("pid", poolId)
            .setMaxResults(1)
            .getResultList();
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    public Optional<CashCompensationCycle> findLatestOpenByPoolId(long poolId) {
        List<CashCompensationCycle> rows = em.createQuery(
                """
                SELECT c FROM CashCompensationCycle c
                WHERE c.pool.id = :pid
                  AND c.status IN :openStatuses
                ORDER BY c.periodEnd DESC
                """,
                CashCompensationCycle.class
            )
            .setParameter("pid", poolId)
            .setParameter(
                "openStatuses",
                List.of(CashCompensationCycleStatus.AWAITING_INBOUND, CashCompensationCycleStatus.AWAITING_OUTBOUND)
            )
            .setMaxResults(1)
            .getResultList();
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    public List<CashCompensationCycle> findByPoolId(long poolId, int limit) {
        return em.createQuery(
                """
                SELECT c FROM CashCompensationCycle c
                JOIN FETCH c.pool p
                WHERE p.id = :pid
                ORDER BY c.periodEnd DESC
                """,
                CashCompensationCycle.class
            )
            .setParameter("pid", poolId)
            .setMaxResults(limit)
            .getResultList();
    }
}
