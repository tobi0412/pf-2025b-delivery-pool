package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.model.ShiftReservationStatus;
import ar.edu.itba.backend.shifts.ShiftReservationTiming;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
public class ShiftReservationJpaDao {

    @PersistenceContext
    private EntityManager em;

    public ShiftReservation save(ShiftReservation reservation) {
        em.persist(reservation);
        return reservation;
    }

    public ShiftReservation merge(ShiftReservation reservation) {
        return em.merge(reservation);
    }

    public void delete(ShiftReservation reservation) {
        em.remove(em.contains(reservation) ? reservation : em.merge(reservation));
    }

    public Optional<ShiftReservation> findById(long id) {
        List<ShiftReservation> found = em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool
                WHERE r.id = :id
                """,
                ShiftReservation.class
            )
            .setParameter("id", id)
            .setMaxResults(1)
            .getResultList();
        return found.isEmpty() ? Optional.empty() : Optional.of(found.getFirst());
    }

    public boolean existsForRider(long riderId, long slotId) {
        Long count = em.createQuery(
                "SELECT COUNT(r) FROM ShiftReservation r WHERE r.rider.id = :riderId AND r.slot.id = :slotId",
                Long.class
            )
            .setParameter("riderId", riderId)
            .setParameter("slotId", slotId)
            .getSingleResult();
        return count != null && count > 0;
    }

    public long countActive(long slotId) {
        Long count = em.createQuery(
                "SELECT COUNT(r) FROM ShiftReservation r WHERE r.slot.id = :slotId",
                Long.class
            )
            .setParameter("slotId", slotId)
            .getSingleResult();
        return count != null ? count : 0L;
    }

    /** Conteos activos por slot del pool (una sola query). Slots sin reservas no aparecen. */
    public Map<Long, Long> countActiveByPoolId(long poolId) {
        List<Object[]> rows = em.createQuery(
                """
                SELECT r.slot.id, COUNT(r)
                FROM ShiftReservation r
                WHERE r.slot.pool.id = :poolId
                GROUP BY r.slot.id
                """,
                Object[].class
            )
            .setParameter("poolId", poolId)
            .getResultList();
        Map<Long, Long> bySlot = new HashMap<>();
        for (Object[] row : rows) {
            bySlot.put((Long) row[0], (Long) row[1]);
        }
        return bySlot;
    }

    public long countBySlotId(long slotId) {
        return countActive(slotId);
    }

    public void deleteAllBySlotId(long slotId) {
        em.createQuery("DELETE FROM ShiftReservation r WHERE r.slot.id = :slotId")
            .setParameter("slotId", slotId)
            .executeUpdate();
    }

    public List<ShiftReservation> findByPoolId(long poolId) {
        return em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool p
                WHERE p.id = :poolId
                ORDER BY s.dayOfWeek, s.startTime, r.id
                """,
                ShiftReservation.class
            )
            .setParameter("poolId", poolId)
            .getResultList();
    }

    public List<ShiftReservation> findBySlotId(long slotId) {
        return em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool
                WHERE s.id = :slotId
                """,
                ShiftReservation.class
            )
            .setParameter("slotId", slotId)
            .getResultList();
    }

    public boolean hasOpenCheckIn(long riderId) {
        Long count = em.createQuery(
                "SELECT COUNT(r) FROM ShiftReservation r WHERE r.rider.id = :riderId AND r.checkedInAt IS NOT NULL",
                Long.class
            )
            .setParameter("riderId", riderId)
            .getSingleResult();
        return count != null && count > 0;
    }

    public List<ShiftReservation> findAllByRiderId(long riderId) {
        return em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.slot s
                JOIN FETCH s.pool
                WHERE r.rider.id = :riderId
                ORDER BY s.dayOfWeek, s.startTime
                """,
                ShiftReservation.class
            )
            .setParameter("riderId", riderId)
            .getResultList();
    }

    public List<ShiftReservation> findUpcomingByRiderId(long riderId, LocalDate ignoredFromDate) {
        return findAllByRiderId(riderId);
    }

    public List<ShiftReservation> findAllWithOpenCheckIn() {
        return em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool
                WHERE r.checkedInAt IS NOT NULL
                  AND r.checkedOutAt IS NULL
                """,
                ShiftReservation.class
            )
            .getResultList();
    }

    public List<ShiftReservation> findOpenCheckInsForRider(long riderId) {
        return em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool
                WHERE r.rider.id = :riderId
                  AND r.checkedInAt IS NOT NULL
                  AND r.checkedOutAt IS NULL
                """,
                ShiftReservation.class
            )
            .setParameter("riderId", riderId)
            .getResultList();
    }

    public List<ShiftReservation> findCheckedInActiveForPool(long poolId, LocalDateTime now) {
        return findAllWithOpenCheckIn().stream()
            .filter(r -> r.getSlot().getPool().getId().equals(poolId))
            .filter(r -> ShiftReservationTiming.isInProgress(r, now))
            .toList();
    }

    public List<ShiftReservation> findAllCheckedInActive(LocalDateTime now) {
        return findAllWithOpenCheckIn().stream()
            .filter(r -> ShiftReservationTiming.isInProgress(r, now))
            .toList();
    }

    public boolean hasCheckedInActiveForRider(long riderId, LocalDateTime now) {
        return findOpenCheckInsForRider(riderId).stream()
            .anyMatch(r -> ShiftReservationTiming.isInProgress(r, now));
    }

    public List<ShiftReservation> findNeedingCheckInReminder(LocalDateTime now, int minutesBeforeStart) {
        return findReserved().stream()
            .filter(r -> r.getCheckInReminderSentAt() == null)
            .filter(r -> {
                LocalDateTime reminderAt = ShiftReservationTiming.slotStart(r).minusMinutes(minutesBeforeStart);
                long diffSeconds = java.time.Duration.between(reminderAt, now).getSeconds();
                return diffSeconds >= 0 && diffSeconds < 90;
            })
            .toList();
    }

    public List<ShiftReservation> findWithoutCheckInPastGrace(
        LocalDateTime now,
        int graceAfterStartMinutes,
        int graceAfterBookingMinutes
    ) {
        return findReserved().stream()
            .filter(r -> !now.isBefore(ShiftReservationTiming.slotStart(r)))
            .filter(r -> ShiftReservationTiming.isPastNoShowGrace(
                r,
                now,
                graceAfterStartMinutes,
                graceAfterBookingMinutes
            ))
            .toList();
    }

    public List<ShiftReservation> findCheckedInOverlappingPeriod(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        return findAllWithOpenCheckIn().stream()
            .filter(r -> r.getSlot().getPool().getId().equals(poolId))
            .filter(r -> {
                LocalDateTime start = r.getCheckedInAt();
                return start != null && start.isBefore(periodEnd);
            })
            .toList();
    }

    public List<ShiftReservation> findEndingBefore(LocalDateTime now) {
        return findAllWithOpenCheckIn().stream()
            .filter(r -> !now.isBefore(ShiftReservationTiming.slotEnd(r)))
            .toList();
    }

    public Optional<ShiftReservation> findOpenCheckInForRider(long riderId) {
        List<ShiftReservation> open = findOpenCheckInsForRider(riderId);
        return open.isEmpty() ? Optional.empty() : Optional.of(open.getFirst());
    }

    public boolean hasOverlappingWeeklySubscription(
        long riderId,
        java.time.DayOfWeek dayOfWeek,
        java.time.LocalTime start,
        java.time.LocalTime end
    ) {
        return findAllByRiderId(riderId).stream()
            .filter(r -> r.getSlot().getDayOfWeek() == dayOfWeek)
            .anyMatch(r -> overlaps(
                r.getSlot().getStartTime(),
                r.getSlot().getEndTime(),
                start,
                end
            ));
    }

    private List<ShiftReservation> findReserved() {
        return em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool
                WHERE r.status = :status
                  AND r.checkedInAt IS NULL
                """,
                ShiftReservation.class
            )
            .setParameter("status", ShiftReservationStatus.RESERVED)
            .getResultList();
    }

    private static boolean overlaps(
        java.time.LocalTime aStart,
        java.time.LocalTime aEnd,
        java.time.LocalTime bStart,
        java.time.LocalTime bEnd
    ) {
        int aStartMinute = aStart.toSecondOfDay();
        int aEndMinute = aEnd.toSecondOfDay();
        int bStartMinute = bStart.toSecondOfDay();
        int bEndMinute = bEnd.toSecondOfDay();
        if (aEndMinute <= aStartMinute) aEndMinute += 24 * 60 * 60;
        if (bEndMinute <= bStartMinute) bEndMinute += 24 * 60 * 60;
        return aStartMinute < bEndMinute && bStartMinute < aEndMinute;
    }
}
