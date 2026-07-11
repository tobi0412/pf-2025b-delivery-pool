package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.PoolShiftSlotException;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public class PoolShiftSlotExceptionJpaDao {

    @PersistenceContext
    private EntityManager em;

    public PoolShiftSlotException save(PoolShiftSlotException exception) {
        em.persist(exception);
        return exception;
    }

    public Optional<PoolShiftSlotException> findBySlotIdAndDate(long slotId, LocalDate serviceDate) {
        List<PoolShiftSlotException> rows = em.createQuery(
                """
                SELECT e FROM PoolShiftSlotException e
                JOIN FETCH e.slot s
                JOIN FETCH s.pool
                WHERE s.id = :slotId AND e.serviceDate = :serviceDate
                """,
                PoolShiftSlotException.class
            )
            .setParameter("slotId", slotId)
            .setParameter("serviceDate", serviceDate)
            .setMaxResults(1)
            .getResultList();
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.getFirst());
    }

    public List<PoolShiftSlotException> findByPoolIdAndDateBetween(
        long poolId,
        LocalDate from,
        LocalDate to
    ) {
        return em.createQuery(
                """
                SELECT e FROM PoolShiftSlotException e
                JOIN FETCH e.slot s
                WHERE s.pool.id = :poolId
                  AND e.serviceDate BETWEEN :from AND :to
                """,
                PoolShiftSlotException.class
            )
            .setParameter("poolId", poolId)
            .setParameter("from", from)
            .setParameter("to", to)
            .getResultList();
    }

    public List<PoolShiftSlotException> findBySlotId(long slotId) {
        return em.createQuery(
                "SELECT e FROM PoolShiftSlotException e WHERE e.slot.id = :slotId ORDER BY e.serviceDate",
                PoolShiftSlotException.class
            )
            .setParameter("slotId", slotId)
            .getResultList();
    }
}
