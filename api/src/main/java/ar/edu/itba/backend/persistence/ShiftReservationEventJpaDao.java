package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.ShiftReservationEvent;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public class ShiftReservationEventJpaDao {

    @PersistenceContext
    private EntityManager em;

    public ShiftReservationEvent save(ShiftReservationEvent event) {
        em.persist(event);
        return event;
    }

    public List<ShiftReservationEvent> findHistoryForRider(
        long riderId,
        LocalDate from,
        LocalDate to
    ) {
        return em.createQuery(
                """
                SELECT e FROM ShiftReservationEvent e
                JOIN FETCH e.rider
                JOIN FETCH e.slot s
                JOIN FETCH s.pool
                WHERE e.rider.id = :riderId
                  AND e.serviceDate BETWEEN :from AND :to
                ORDER BY e.occurredAt DESC, e.id DESC
                """,
                ShiftReservationEvent.class
            )
            .setParameter("riderId", riderId)
            .setParameter("from", from)
            .setParameter("to", to)
            .getResultList();
    }

    public List<ShiftReservationEvent> findHistoryForPool(
        long poolId,
        LocalDate from,
        LocalDate to,
        Long riderId
    ) {
        var query = em.createQuery(
                """
                SELECT e FROM ShiftReservationEvent e
                JOIN FETCH e.rider
                JOIN FETCH e.slot s
                JOIN FETCH s.pool p
                WHERE p.id = :poolId
                  AND e.serviceDate BETWEEN :from AND :to
                  AND (:riderId IS NULL OR e.rider.id = :riderId)
                ORDER BY e.occurredAt DESC, e.id DESC
                """,
                ShiftReservationEvent.class
            )
            .setParameter("poolId", poolId)
            .setParameter("from", from)
            .setParameter("to", to)
            .setParameter("riderId", riderId);
        return query.getResultList();
    }

    /**
     * Eventos COMPLETED cuyo slot cae en el período (honorario H1).
     */
    public List<ShiftReservationEvent> findBillableCompletedInPoolBetween(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        LocalDate fromDate = periodStart.toLocalDate().minusDays(1);
        LocalDate toDate = periodEnd.toLocalDate().plusDays(1);
        List<ShiftReservationEvent> candidates = em.createQuery(
                """
                SELECT e FROM ShiftReservationEvent e
                JOIN FETCH e.rider r
                JOIN FETCH e.slot s
                JOIN FETCH s.pool p
                WHERE p.id = :poolId
                  AND e.eventType = :eventType
                  AND e.serviceDate >= :fromDate
                  AND e.serviceDate <= :toDate
                ORDER BY e.serviceDate, s.startTime
                """,
                ShiftReservationEvent.class
            )
            .setParameter("poolId", poolId)
            .setParameter("eventType", ShiftReservationEventType.COMPLETED)
            .setParameter("fromDate", fromDate)
            .setParameter("toDate", toDate)
            .getResultList();

        return candidates.stream()
            .filter(e -> slotOverlapsPeriod(e, periodStart, periodEnd))
            .toList();
    }

    public void deleteAllBySlotId(long slotId) {
        em.createQuery("DELETE FROM ShiftReservationEvent e WHERE e.slot.id = :slotId")
            .setParameter("slotId", slotId)
            .executeUpdate();
    }

    private static boolean slotOverlapsPeriod(
        ShiftReservationEvent event,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        LocalDateTime slotStart = LocalDateTime.of(event.getServiceDate(), event.getSlot().getStartTime());
        LocalDateTime slotEnd = LocalDateTime.of(event.getServiceDate(), event.getSlot().getEndTime());
        return !slotEnd.isBefore(periodStart) && !slotStart.isAfter(periodEnd);
    }
}
