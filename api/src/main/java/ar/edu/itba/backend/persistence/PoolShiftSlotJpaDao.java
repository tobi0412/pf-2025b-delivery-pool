package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.PoolShiftSlot;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.LockModeType;
import org.springframework.stereotype.Repository;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

@Repository
public class PoolShiftSlotJpaDao {

    @PersistenceContext
    private EntityManager em;

    public PoolShiftSlot save(PoolShiftSlot slot) {
        em.persist(slot);
        return slot;
    }

    public PoolShiftSlot merge(PoolShiftSlot slot) {
        return em.merge(slot);
    }

    public Optional<PoolShiftSlot> findById(long id) {
        List<PoolShiftSlot> rows = em.createQuery(
                "SELECT s FROM PoolShiftSlot s JOIN FETCH s.pool WHERE s.id = :id",
                PoolShiftSlot.class
            )
            .setParameter("id", id)
            .setMaxResults(1)
            .getResultList();
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.getFirst());
    }

    public Optional<PoolShiftSlot> findByIdForUpdate(long id) {
        List<PoolShiftSlot> rows = em.createQuery(
                "SELECT s FROM PoolShiftSlot s JOIN FETCH s.pool WHERE s.id = :id",
                PoolShiftSlot.class
            )
            .setParameter("id", id)
            .setLockMode(LockModeType.PESSIMISTIC_WRITE)
            .setMaxResults(1)
            .getResultList();
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.getFirst());
    }

    public List<PoolShiftSlot> findByPoolId(long poolId) {
        return em.createQuery(
                "SELECT s FROM PoolShiftSlot s WHERE s.pool.id = :poolId",
                PoolShiftSlot.class
            )
            .setParameter("poolId", poolId)
            .getResultList();
    }

    public List<PoolShiftSlot> findAllOrderedById() {
        return em.createQuery(
                "SELECT s FROM PoolShiftSlot s JOIN FETCH s.pool ORDER BY s.id",
                PoolShiftSlot.class
            )
            .getResultList();
    }

    public void deleteById(long id) {
        PoolShiftSlot slot = em.find(PoolShiftSlot.class, id);
        if (slot != null) {
            em.remove(slot);
        }
    }

    public boolean existsExactDuplicate(
        long poolId,
        DayOfWeek dayOfWeek,
        LocalDate localDate,
        LocalTime startTime,
        LocalTime endTime,
        String label,
        int maxMotorcycles,
        Long excludeId
    ) {
        String normalizedLabel = label != null ? label.trim() : "";
        var query = em.createQuery(
                """
                SELECT COUNT(s) FROM PoolShiftSlot s
                WHERE s.pool.id = :poolId
                  AND s.startTime = :startTime
                  AND s.endTime = :endTime
                  AND s.maxMotorcycles = :maxMotorcycles
                  AND (
                    (:dayOfWeek IS NOT NULL AND s.dayOfWeek = :dayOfWeek)
                    OR (:localDate IS NOT NULL AND s.localDate = :localDate)
                  )
                  AND (:excludeId IS NULL OR s.id <> :excludeId)
                  AND (
                    (:normalizedLabel = '' AND (s.label IS NULL OR TRIM(s.label) = ''))
                    OR (s.label IS NOT NULL AND TRIM(s.label) = :normalizedLabel)
                  )
                """,
                Long.class
            )
            .setParameter("poolId", poolId)
            .setParameter("dayOfWeek", dayOfWeek)
            .setParameter("localDate", localDate)
            .setParameter("startTime", startTime)
            .setParameter("endTime", endTime)
            .setParameter("maxMotorcycles", maxMotorcycles)
            .setParameter("normalizedLabel", normalizedLabel)
            .setParameter("excludeId", excludeId);
        return query.getSingleResult() > 0;
    }
}
