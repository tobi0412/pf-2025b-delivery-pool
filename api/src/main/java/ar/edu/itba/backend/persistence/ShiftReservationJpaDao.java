package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.ShiftReservation;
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

    private static final String CHECKED_IN_ACTIVE_SLOT_PREDICATE = """
          AND r.checkedInAt IS NOT NULL
          AND r.checkedOutAt IS NULL
          AND r.serviceDate = :today
          AND s.startTime <= :currentTime
          AND s.endTime > :currentTime
        """;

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
        var found = em.createQuery(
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

    public boolean existsForRider(long riderId, long slotId, LocalDate serviceDate) {
        Long count = em.createQuery(
                """
                SELECT COUNT(r) FROM ShiftReservation r
                WHERE r.rider.id = :riderId
                  AND r.slot.id = :slotId
                  AND r.serviceDate = :serviceDate
                """,
                Long.class
            )
            .setParameter("riderId", riderId)
            .setParameter("slotId", slotId)
            .setParameter("serviceDate", serviceDate)
            .getSingleResult();
        return count != null && count > 0;
    }

    public long countActive(long slotId, LocalDate serviceDate) {
        Long count = em.createQuery(
                """
                SELECT COUNT(r) FROM ShiftReservation r
                WHERE r.slot.id = :slotId
                  AND r.serviceDate = :serviceDate
                """,
                Long.class
            )
            .setParameter("slotId", slotId)
            .setParameter("serviceDate", serviceDate)
            .getSingleResult();
        return count != null ? count : 0L;
    }

    public Map<String, Long> countActiveByPoolAndDateRange(long poolId, LocalDate from, LocalDate to) {
        List<Object[]> rows = em.createQuery(
                """
                SELECT r.slot.id, r.serviceDate, COUNT(r)
                FROM ShiftReservation r
                WHERE r.slot.pool.id = :poolId
                  AND r.serviceDate BETWEEN :from AND :to
                GROUP BY r.slot.id, r.serviceDate
                """,
                Object[].class
            )
            .setParameter("poolId", poolId)
            .setParameter("from", from)
            .setParameter("to", to)
            .getResultList();

        Map<String, Long> counts = new HashMap<>();
        for (Object[] row : rows) {
            Long slotId = (Long) row[0];
            LocalDate serviceDate = (LocalDate) row[1];
            Long count = (Long) row[2];
            counts.put(slotDateKey(slotId, serviceDate), count != null ? count : 0L);
        }
        return counts;
    }

    public static String slotDateKey(long slotId, LocalDate serviceDate) {
        return slotId + "|" + serviceDate;
    }

    public long countBySlotId(long slotId) {
        Long count = em.createQuery(
                "SELECT COUNT(r) FROM ShiftReservation r WHERE r.slot.id = :slotId",
                Long.class
            )
            .setParameter("slotId", slotId)
            .getSingleResult();
        return count != null ? count : 0L;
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
                ORDER BY r.serviceDate, s.startTime, r.id
                """,
                ShiftReservation.class
            )
            .setParameter("poolId", poolId)
            .getResultList();
    }

    public boolean hasOpenCheckIn(long riderId) {
        Long count = em.createQuery(
                """
                SELECT COUNT(r) FROM ShiftReservation r
                WHERE r.rider.id = :riderId
                  AND r.checkedInAt IS NOT NULL
                  AND r.checkedOutAt IS NULL
                """,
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
                WHERE r.rider.id = :riderId
                """,
                ShiftReservation.class
            )
            .setParameter("riderId", riderId)
            .getResultList();
    }

    public List<ShiftReservation> findUpcomingByRiderId(long riderId, LocalDate fromDate) {
        return em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.slot s
                JOIN FETCH s.pool
                WHERE r.rider.id = :riderId
                  AND r.serviceDate >= :fromDate
                ORDER BY r.serviceDate, s.startTime
                """,
                ShiftReservation.class
            )
            .setParameter("riderId", riderId)
            .setParameter("fromDate", fromDate)
            .getResultList();
    }

    public List<ShiftReservation> findCheckedInActiveForPool(long poolId, LocalDateTime now) {
        LocalDate today = now.toLocalDate();
        return em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool p
                WHERE p.id = :poolId
                """ + CHECKED_IN_ACTIVE_SLOT_PREDICATE + """
                """,
                ShiftReservation.class
            )
            .setParameter("poolId", poolId)
            .setParameter("today", today)
            .setParameter("currentTime", now.toLocalTime())
            .getResultList();
    }

    public List<ShiftReservation> findAllCheckedInActive(LocalDateTime now) {
        LocalDate today = now.toLocalDate();
        return em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool p
                WHERE 1=1
                """ + CHECKED_IN_ACTIVE_SLOT_PREDICATE + """
                """,
                ShiftReservation.class
            )
            .setParameter("today", today)
            .setParameter("currentTime", now.toLocalTime())
            .getResultList();
    }

    /** Check-in abierto sin filtrar por fecha/hora (filtrar con reloj del pool en servicio). */
    public List<ShiftReservation> findAllWithOpenCheckIn() {
        return em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool p
                WHERE r.checkedInAt IS NOT NULL
                  AND r.checkedOutAt IS NULL
                """,
                ShiftReservation.class
            )
            .getResultList();
    }

    public boolean hasCheckedInActiveForRider(long riderId, LocalDateTime now) {
        LocalDate today = now.toLocalDate();
        Long count = em.createQuery(
                """
                SELECT COUNT(r) FROM ShiftReservation r
                JOIN r.slot s
                WHERE r.rider.id = :riderId
                """ + CHECKED_IN_ACTIVE_SLOT_PREDICATE + """
                """,
                Long.class
            )
            .setParameter("riderId", riderId)
            .setParameter("today", today)
            .setParameter("currentTime", now.toLocalTime())
            .getSingleResult();
        return count != null && count > 0;
    }

    public List<ShiftReservation> findNeedingCheckInReminder(LocalDateTime now, int minutesBeforeStart) {
        LocalDate today = now.toLocalDate();
        LocalDate tomorrow = today.plusDays(1);
        List<ShiftReservation> active = em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool
                WHERE r.checkedInAt IS NULL
                  AND r.checkInReminderSentAt IS NULL
                  AND r.serviceDate >= :today
                  AND r.serviceDate <= :tomorrow
                """,
                ShiftReservation.class
            )
            .setParameter("today", today)
            .setParameter("tomorrow", tomorrow)
            .getResultList();

        return active.stream()
            .filter(r -> {
                LocalDateTime slotStart = LocalDateTime.of(r.getServiceDate(), r.getSlot().getStartTime());
                LocalDateTime reminderAt = slotStart.minusMinutes(minutesBeforeStart);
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
        LocalDate today = now.toLocalDate();
        List<ShiftReservation> active = em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool
                WHERE r.checkedInAt IS NULL
                  AND r.serviceDate = :today
                """,
                ShiftReservation.class
            )
            .setParameter("today", today)
            .getResultList();

        return active.stream()
            .filter(r -> ShiftReservationTiming.isPastNoShowGrace(
                r,
                now,
                graceAfterStartMinutes,
                graceAfterBookingMinutes
            ))
            .toList();
    }

    /** Reservas con check-in abierto cuyo slot cae en el período (honorario parcial). */
    public List<ShiftReservation> findCheckedInOverlappingPeriod(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        LocalDate fromDate = periodStart.toLocalDate().minusDays(1);
        LocalDate toDate = periodEnd.toLocalDate().plusDays(1);
        List<ShiftReservation> candidates = em.createQuery(
                """
                SELECT r FROM ShiftReservation r
                JOIN FETCH r.rider rider
                JOIN FETCH r.slot s
                JOIN FETCH s.pool p
                WHERE p.id = :poolId
                  AND r.serviceDate >= :fromDate
                  AND r.serviceDate <= :toDate
                  AND r.checkedInAt IS NOT NULL
                ORDER BY r.serviceDate, s.startTime
                """,
                ShiftReservation.class
            )
            .setParameter("poolId", poolId)
            .setParameter("fromDate", fromDate)
            .setParameter("toDate", toDate)
            .getResultList();

        return candidates.stream()
            .filter(r -> slotOverlapsPeriod(r, periodStart, periodEnd))
            .toList();
    }

    private static boolean slotOverlapsPeriod(
        ShiftReservation reservation,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        LocalDateTime slotStart = LocalDateTime.of(reservation.getServiceDate(), reservation.getSlot().getStartTime());
        LocalDateTime slotEnd = LocalDateTime.of(reservation.getServiceDate(), reservation.getSlot().getEndTime());
        return !slotEnd.isBefore(periodStart) && !slotStart.isAfter(periodEnd);
    }
}
