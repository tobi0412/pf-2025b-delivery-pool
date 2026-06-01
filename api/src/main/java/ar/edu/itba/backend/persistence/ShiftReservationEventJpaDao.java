package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.ShiftReservationEvent;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import ar.edu.itba.backend.shifts.PoolLocalClock;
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

    public List<ShiftReservationEvent> findHistoryForRider(long riderId, LocalDate from, LocalDate to) {
        return em.createQuery(
                """
                SELECT e FROM ShiftReservationEvent e
                JOIN FETCH e.rider
                LEFT JOIN FETCH e.slot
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

    public List<ShiftReservationEvent> findHistoryForPool(long poolId, LocalDate from, LocalDate to, Long riderId) {
        return em.createQuery(
                """
                SELECT e FROM ShiftReservationEvent e
                JOIN FETCH e.rider
                LEFT JOIN FETCH e.slot
                WHERE e.poolId = :poolId
                  AND e.serviceDate BETWEEN :from AND :to
                  AND (:riderId IS NULL OR e.rider.id = :riderId)
                ORDER BY e.occurredAt DESC, e.id DESC
                """,
                ShiftReservationEvent.class
            )
            .setParameter("poolId", poolId)
            .setParameter("from", from)
            .setParameter("to", to)
            .setParameter("riderId", riderId)
            .getResultList();
    }

    public List<ShiftReservationEvent> findBillableCompletedInPoolBetween(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        return em.createQuery(
                """
                SELECT e FROM ShiftReservationEvent e
                JOIN FETCH e.rider
                LEFT JOIN FETCH e.slot
                WHERE e.poolId = :poolId
                  AND e.eventType = :eventType
                  AND e.presenceStartedAt IS NOT NULL
                  AND e.presenceEndedAt IS NOT NULL
                  AND e.presenceStartedAt < :periodEnd
                  AND e.presenceEndedAt > :periodStart
                ORDER BY e.presenceStartedAt
                """,
                ShiftReservationEvent.class
            )
            .setParameter("poolId", poolId)
            .setParameter("eventType", ShiftReservationEventType.COMPLETED)
            .setParameter("periodStart", PoolLocalClock.toInstant(periodStart))
            .setParameter("periodEnd", PoolLocalClock.toInstant(periodEnd))
            .getResultList();
    }

    /**
     * Historial de turnos es inmutable: un slot se desactiva, nunca borra sus eventos.
     */
    public void deleteAllBySlotId(long slotId) {
        // Intentionally empty.
    }
}
