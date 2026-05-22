package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.CashCompensationTransfer;
import ar.edu.itba.backend.model.CashCompensationTransferDirection;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class CashCompensationTransferJpaDao {

    @PersistenceContext
    private EntityManager em;

    public CashCompensationTransfer create(CashCompensationTransfer transfer) {
        em.persist(transfer);
        return transfer;
    }

    public CashCompensationTransfer merge(CashCompensationTransfer transfer) {
        return em.merge(transfer);
    }

    public Optional<CashCompensationTransfer> findById(long id) {
        return Optional.ofNullable(em.find(CashCompensationTransfer.class, id));
    }

    public Optional<CashCompensationTransfer> findByIdWithCycleAndBusiness(long id) {
        List<CashCompensationTransfer> rows = em.createQuery(
                """
                SELECT t FROM CashCompensationTransfer t
                JOIN FETCH t.cycle c
                JOIN FETCH t.business b
                JOIN FETCH c.pool
                WHERE t.id = :id
                """,
                CashCompensationTransfer.class
            )
            .setParameter("id", id)
            .setMaxResults(1)
            .getResultList();
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    public List<CashCompensationTransfer> findByCycleId(long cycleId) {
        return em.createQuery(
                """
                SELECT t FROM CashCompensationTransfer t
                JOIN FETCH t.business b
                WHERE t.cycle.id = :cid
                ORDER BY t.direction ASC, b.name ASC
                """,
                CashCompensationTransfer.class
            )
            .setParameter("cid", cycleId)
            .getResultList();
    }

    public List<CashCompensationTransfer> findByCycleIdAndBusinessId(long cycleId, long businessId) {
        return em.createQuery(
                """
                SELECT t FROM CashCompensationTransfer t
                JOIN FETCH t.business b
                WHERE t.cycle.id = :cid AND t.business.id = :bid
                ORDER BY t.id ASC
                """,
                CashCompensationTransfer.class
            )
            .setParameter("cid", cycleId)
            .setParameter("bid", businessId)
            .getResultList();
    }

    public long countByCycleIdAndDirection(long cycleId, CashCompensationTransferDirection direction) {
        Long count = em.createQuery(
                """
                SELECT COUNT(t) FROM CashCompensationTransfer t
                WHERE t.cycle.id = :cid AND t.direction = :dir
                """,
                Long.class
            )
            .setParameter("cid", cycleId)
            .setParameter("dir", direction)
            .getSingleResult();
        return count != null ? count : 0L;
    }
}
