package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.RiderShiftBooking;
import ar.edu.itba.backend.model.ShiftBookingStatus;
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
public class RiderShiftBookingJpaDao {

    @PersistenceContext
    private EntityManager em;

    public RiderShiftBooking save(RiderShiftBooking booking) {
        em.persist(booking);
        return booking;
    }

    public RiderShiftBooking merge(RiderShiftBooking booking) {
        return em.merge(booking);
    }

    public Optional<RiderShiftBooking> findById(long id) {
        var found = em.createQuery(
                """
                SELECT b FROM RiderShiftBooking b
                JOIN FETCH b.rider
                JOIN FETCH b.slot s
                JOIN FETCH s.pool
                WHERE b.id = :id
                """,
                RiderShiftBooking.class
            )
            .setParameter("id", id)
            .setMaxResults(1)
            .getResultList();
        return found.isEmpty() ? Optional.empty() : Optional.of(found.get(0));
    }

    public boolean existsBookedForRider(long riderId, long slotId, LocalDate serviceDate) {
        Long count = em.createQuery(
                """
                SELECT COUNT(b) FROM RiderShiftBooking b
                WHERE b.rider.id = :riderId
                  AND b.slot.id = :slotId
                  AND b.serviceDate = :serviceDate
                  AND b.status = :status
                """,
                Long.class
            )
            .setParameter("riderId", riderId)
            .setParameter("slotId", slotId)
            .setParameter("serviceDate", serviceDate)
            .setParameter("status", ShiftBookingStatus.BOOKED)
            .getSingleResult();
        return count != null && count > 0;
    }

    public Optional<RiderShiftBooking> findAnyByRiderSlotAndDate(
        long riderId,
        long slotId,
        LocalDate serviceDate
    ) {
        var found = em.createQuery(
                """
                SELECT b FROM RiderShiftBooking b
                JOIN FETCH b.slot
                WHERE b.rider.id = :riderId
                  AND b.slot.id = :slotId
                  AND b.serviceDate = :serviceDate
                """,
                RiderShiftBooking.class
            )
            .setParameter("riderId", riderId)
            .setParameter("slotId", slotId)
            .setParameter("serviceDate", serviceDate)
            .setMaxResults(1)
            .getResultList();
        return found.isEmpty() ? Optional.empty() : Optional.of(found.getFirst());
    }

    public long countBooked(long slotId, LocalDate serviceDate) {
        Long count = em.createQuery(
                """
                SELECT COUNT(b) FROM RiderShiftBooking b
                WHERE b.slot.id = :slotId
                  AND b.serviceDate = :serviceDate
                  AND b.status = :status
                """,
                Long.class
            )
            .setParameter("slotId", slotId)
            .setParameter("serviceDate", serviceDate)
            .setParameter("status", ShiftBookingStatus.BOOKED)
            .getSingleResult();
        return count != null ? count : 0L;
    }

    public Map<String, Long> countBookedByPoolAndDateRange(long poolId, LocalDate from, LocalDate to) {
        List<Object[]> rows = em.createQuery(
                """
                SELECT b.slot.id, b.serviceDate, COUNT(b)
                FROM RiderShiftBooking b
                WHERE b.slot.pool.id = :poolId
                  AND b.serviceDate BETWEEN :from AND :to
                  AND b.status = :status
                GROUP BY b.slot.id, b.serviceDate
                """,
                Object[].class
            )
            .setParameter("poolId", poolId)
            .setParameter("from", from)
            .setParameter("to", to)
            .setParameter("status", ShiftBookingStatus.BOOKED)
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
                "SELECT COUNT(b) FROM RiderShiftBooking b WHERE b.slot.id = :slotId",
                Long.class
            )
            .setParameter("slotId", slotId)
            .getSingleResult();
        return count != null ? count : 0L;
    }

    public void deleteAllBySlotId(long slotId) {
        em.createQuery("DELETE FROM RiderShiftBooking b WHERE b.slot.id = :slotId")
            .setParameter("slotId", slotId)
            .executeUpdate();
    }

    public List<RiderShiftBooking> findByPoolId(long poolId) {
        return em.createQuery(
                """
                SELECT b FROM RiderShiftBooking b
                JOIN FETCH b.rider
                JOIN FETCH b.slot s
                JOIN FETCH s.pool p
                WHERE p.id = :poolId
                ORDER BY b.serviceDate, s.startTime, b.id
                """,
                RiderShiftBooking.class
            )
            .setParameter("poolId", poolId)
            .getResultList();
    }

    public boolean hasOpenCheckIn(long riderId) {
        Long count = em.createQuery(
                """
                SELECT COUNT(b) FROM RiderShiftBooking b
                WHERE b.rider.id = :riderId
                  AND b.status = :status
                  AND b.checkedInAt IS NOT NULL
                  AND b.checkedOutAt IS NULL
                """,
                Long.class
            )
            .setParameter("riderId", riderId)
            .setParameter("status", ShiftBookingStatus.BOOKED)
            .getSingleResult();
        return count != null && count > 0;
    }

    public List<RiderShiftBooking> findAllBookedByRiderId(long riderId) {
        return em.createQuery(
                """
                SELECT b FROM RiderShiftBooking b
                JOIN FETCH b.slot s
                WHERE b.rider.id = :riderId
                  AND b.status = :status
                """,
                RiderShiftBooking.class
            )
            .setParameter("riderId", riderId)
            .setParameter("status", ShiftBookingStatus.BOOKED)
            .getResultList();
    }

    public List<RiderShiftBooking> findUpcomingByRiderId(long riderId, LocalDate fromDate) {
        return em.createQuery(
                """
                SELECT b FROM RiderShiftBooking b
                JOIN FETCH b.slot s
                JOIN FETCH s.pool
                WHERE b.rider.id = :riderId
                  AND b.serviceDate >= :fromDate
                  AND b.status = :status
                ORDER BY b.serviceDate, s.startTime
                """,
                RiderShiftBooking.class
            )
            .setParameter("riderId", riderId)
            .setParameter("fromDate", fromDate)
            .setParameter("status", ShiftBookingStatus.BOOKED)
            .getResultList();
    }

    /**
     * Bookings BOOKED con check-in activo (sin check-out) cuyo slot incluye {@code now}.
     */
    public List<RiderShiftBooking> findCheckedInActiveForPool(long poolId, LocalDateTime now) {
        LocalDate today = now.toLocalDate();
        return em.createQuery(
                """
                SELECT b FROM RiderShiftBooking b
                JOIN FETCH b.rider r
                JOIN FETCH b.slot s
                JOIN FETCH s.pool p
                WHERE p.id = :poolId
                  AND b.status = :status
                  AND b.checkedInAt IS NOT NULL
                  AND b.checkedOutAt IS NULL
                  AND b.serviceDate = :today
                  AND s.startTime <= :currentTime
                  AND s.endTime > :currentTime
                """,
                RiderShiftBooking.class
            )
            .setParameter("poolId", poolId)
            .setParameter("status", ShiftBookingStatus.BOOKED)
            .setParameter("today", today)
            .setParameter("currentTime", now.toLocalTime())
            .getResultList();
    }

    /**
     * BOOKED sin check-in cuyo inicio de slot cae en ~15 minutos (ventana del scheduler).
     */
    public List<RiderShiftBooking> findBookedNeedingCheckInReminder(LocalDateTime now, int minutesBeforeStart) {
        LocalDate today = now.toLocalDate();
        LocalDate tomorrow = today.plusDays(1);
        List<RiderShiftBooking> booked = em.createQuery(
                """
                SELECT b FROM RiderShiftBooking b
                JOIN FETCH b.rider
                JOIN FETCH b.slot s
                JOIN FETCH s.pool
                WHERE b.status = :status
                  AND b.checkedInAt IS NULL
                  AND b.checkInReminderSentAt IS NULL
                  AND b.serviceDate >= :today
                  AND b.serviceDate <= :tomorrow
                """,
                RiderShiftBooking.class
            )
            .setParameter("status", ShiftBookingStatus.BOOKED)
            .setParameter("today", today)
            .setParameter("tomorrow", tomorrow)
            .getResultList();

        return booked.stream()
            .filter(b -> {
                LocalDateTime slotStart = LocalDateTime.of(b.getServiceDate(), b.getSlot().getStartTime());
                LocalDateTime reminderAt = slotStart.minusMinutes(minutesBeforeStart);
                long diffSeconds = java.time.Duration.between(reminderAt, now).getSeconds();
                return diffSeconds >= 0 && diffSeconds < 90;
            })
            .toList();
    }

    /**
     * BOOKED sin check-in donde inicio + gracia ya pasó.
     */
    public List<RiderShiftBooking> findBookedWithoutCheckInPastGrace(LocalDateTime now, int graceMinutes) {
        LocalDate today = now.toLocalDate();
        List<RiderShiftBooking> booked = em.createQuery(
                """
                SELECT b FROM RiderShiftBooking b
                JOIN FETCH b.rider
                JOIN FETCH b.slot s
                JOIN FETCH s.pool
                WHERE b.status = :status
                  AND b.checkedInAt IS NULL
                  AND b.serviceDate = :today
                """,
                RiderShiftBooking.class
            )
            .setParameter("status", ShiftBookingStatus.BOOKED)
            .setParameter("today", today)
            .getResultList();

        return booked.stream()
            .filter(b -> {
                LocalDateTime slotStart = LocalDateTime.of(b.getServiceDate(), b.getSlot().getStartTime());
                LocalDateTime graceEnd = slotStart.plusMinutes(graceMinutes);
                return !now.isBefore(graceEnd);
            })
            .toList();
    }

    /**
     * Reservas facturables (COMPLETED o check-in válido) cuyo slot cae en el período.
     */
    public List<RiderShiftBooking> findBillableInPoolBetween(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        LocalDate fromDate = periodStart.toLocalDate().minusDays(1);
        LocalDate toDate = periodEnd.toLocalDate().plusDays(1);
        List<RiderShiftBooking> candidates = em.createQuery(
                """
                SELECT b FROM RiderShiftBooking b
                JOIN FETCH b.rider r
                JOIN FETCH b.slot s
                JOIN FETCH s.pool p
                WHERE p.id = :poolId
                  AND b.serviceDate >= :fromDate
                  AND b.serviceDate <= :toDate
                  AND b.status IN :statuses
                ORDER BY b.serviceDate, s.startTime
                """,
                RiderShiftBooking.class
            )
            .setParameter("poolId", poolId)
            .setParameter("fromDate", fromDate)
            .setParameter("toDate", toDate)
            .setParameter("statuses", List.of(ShiftBookingStatus.COMPLETED, ShiftBookingStatus.BOOKED))
            .getResultList();

        return candidates.stream()
            .filter(b -> isBillableBooking(b))
            .filter(b -> slotOverlapsPeriod(b, periodStart, periodEnd))
            .toList();
    }

    private static boolean isBillableBooking(RiderShiftBooking booking) {
        if (booking.getStatus() == ShiftBookingStatus.COMPLETED) {
            return true;
        }
        return booking.getStatus() == ShiftBookingStatus.BOOKED && booking.getCheckedInAt() != null;
    }

    private static boolean slotOverlapsPeriod(
        RiderShiftBooking booking,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        LocalDateTime slotStart = LocalDateTime.of(booking.getServiceDate(), booking.getSlot().getStartTime());
        LocalDateTime slotEnd = LocalDateTime.of(booking.getServiceDate(), booking.getSlot().getEndTime());
        return !slotEnd.isBefore(periodStart) && !slotStart.isAfter(periodEnd);
    }
}
