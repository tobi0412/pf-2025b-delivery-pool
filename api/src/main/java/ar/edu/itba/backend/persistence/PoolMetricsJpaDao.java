package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.CashCompensationCycleStatus;
import ar.edu.itba.backend.model.ComplianceEventCode;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.PoolJoinRequestStatus;
import ar.edu.itba.backend.model.RiderPayAdjustmentCode;
import ar.edu.itba.backend.model.RiderPayAdjustmentType;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public class PoolMetricsJpaDao {

    /** Diferencia en minutos entre dos timestamps (PostgreSQL / H2 MODE=PostgreSQL). */
    private static String minutesBetween(String endColumn, String startColumn) {
        return "(EXTRACT(EPOCH FROM (" + endColumn + " - " + startColumn + ")) / 60)";
    }

    @PersistenceContext
    private EntityManager em;

    public long countDeliveredByBusinessBetween(long businessId, LocalDateTime start, LocalDateTime end) {
        return countByBusinessStatusDateField(businessId, OrderStatus.DELIVERED, "deliveredDate", start, end);
    }

    public long countCancelledByBusinessBetween(long businessId, LocalDateTime start, LocalDateTime end) {
        return countByBusinessStatusDateField(businessId, OrderStatus.CANCELLED, "cancelledDate", start, end);
    }

    public long countDeliveredByPoolBetween(long poolId, LocalDateTime start, LocalDateTime end) {
        Long n = em.createQuery(
                """
                SELECT COUNT(o) FROM Order o JOIN o.business b
                WHERE o.status = :st AND b.pool.id = :pid
                  AND o.deliveredDate >= :start AND o.deliveredDate <= :end
                """,
                Long.class
            )
            .setParameter("st", OrderStatus.DELIVERED)
            .setParameter("pid", poolId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countOrdersCreatedByPoolBetween(long poolId, LocalDateTime start, LocalDateTime end) {
        Long n = em.createQuery(
                """
                SELECT COUNT(o) FROM Order o JOIN o.business b
                WHERE b.pool.id = :pid
                  AND o.creationDate >= :start AND o.creationDate <= :end
                """,
                Long.class
            )
            .setParameter("pid", poolId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countCancelledByPoolBetween(long poolId, LocalDateTime start, LocalDateTime end) {
        Long n = em.createQuery(
                """
                SELECT COUNT(o) FROM Order o JOIN o.business b
                WHERE o.status = :st AND b.pool.id = :pid
                  AND o.cancelledDate >= :start AND o.cancelledDate <= :end
                """,
                Long.class
            )
            .setParameter("st", OrderStatus.CANCELLED)
            .setParameter("pid", poolId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countGeocodeFailedCreatedBetween(long businessId, LocalDateTime start, LocalDateTime end) {
        Long n = em.createQuery(
                """
                SELECT COUNT(o) FROM Order o
                WHERE o.business.id = :bid
                  AND o.geocodeFailed = true
                  AND o.creationDate >= :start AND o.creationDate <= :end
                """,
                Long.class
            )
            .setParameter("bid", businessId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public List<Double> assignmentDurationsMinutes(long businessId, LocalDateTime start, LocalDateTime end) {
        return durationMinutes(
            businessId,
            start,
            end,
            "o.assigned_date IS NOT NULL AND o.creation_date IS NOT NULL",
            minutesBetween("o.assigned_date", "o.creation_date")
        );
    }

    public List<Double> pickupDurationsMinutes(long businessId, LocalDateTime start, LocalDateTime end) {
        return durationMinutes(
            businessId,
            start,
            end,
            "o.picked_up_date IS NOT NULL AND o.assigned_date IS NOT NULL",
            minutesBetween("o.picked_up_date", "o.assigned_date")
        );
    }

    public List<Double> totalDeliveryDurationsMinutes(long businessId, LocalDateTime start, LocalDateTime end) {
        return durationMinutes(
            businessId,
            start,
            end,
            "o.delivered_date IS NOT NULL AND o.creation_date IS NOT NULL",
            minutesBetween("o.delivered_date", "o.creation_date")
        );
    }

    public long countAssignedWithinThreshold(long businessId, LocalDateTime start, LocalDateTime end, int thresholdMinutes) {
        Number n = (Number) em.createNativeQuery(
                """
                SELECT COUNT(*) FROM orders o
                WHERE o.business_id = :bid
                  AND o.status = 'DELIVERED'
                  AND o.delivered_date >= :start AND o.delivered_date <= :end
                  AND o.assigned_date IS NOT NULL
                  AND o.creation_date IS NOT NULL
                  AND %s <= :threshold
                """.formatted(minutesBetween("o.assigned_date", "o.creation_date"))
            )
            .setParameter("bid", businessId)
            .setParameter("start", start)
            .setParameter("end", end)
            .setParameter("threshold", thresholdMinutes)
            .getSingleResult();
        return n != null ? n.longValue() : 0L;
    }

    public long countAssignedDelivered(long businessId, LocalDateTime start, LocalDateTime end) {
        Long n = em.createQuery(
                """
                SELECT COUNT(o) FROM Order o
                WHERE o.business.id = :bid
                  AND o.status = :st
                  AND o.deliveredDate >= :start AND o.deliveredDate <= :end
                  AND o.assignedDate IS NOT NULL
                """,
                Long.class
            )
            .setParameter("bid", businessId)
            .setParameter("st", OrderStatus.DELIVERED)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> ordersByDay(long businessId, LocalDateTime start, LocalDateTime end) {
        return em.createNativeQuery(
                """
                SELECT CAST(o.delivered_date AS DATE) AS d, COUNT(*) AS c
                FROM orders o
                WHERE o.business_id = :bid
                  AND o.status = 'DELIVERED'
                  AND o.delivered_date >= :start AND o.delivered_date <= :end
                GROUP BY CAST(o.delivered_date AS DATE)
                ORDER BY d
                """
            )
            .setParameter("bid", businessId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getResultList();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> ordersByHour(long businessId, LocalDateTime start, LocalDateTime end) {
        return em.createNativeQuery(
                """
                SELECT EXTRACT(HOUR FROM o.delivered_date) AS h, COUNT(*) AS c
                FROM orders o
                WHERE o.business_id = :bid
                  AND o.status = 'DELIVERED'
                  AND o.delivered_date >= :start AND o.delivered_date <= :end
                GROUP BY EXTRACT(HOUR FROM o.delivered_date)
                ORDER BY h
                """
            )
            .setParameter("bid", businessId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getResultList();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> ordersByWeekday(long businessId, LocalDateTime start, LocalDateTime end) {
        return em.createNativeQuery(
                """
                SELECT MOD(CAST(EXTRACT(DOW FROM o.delivered_date) AS INT) + 6, 7) + 1 AS wd, COUNT(*) AS c
                FROM orders o
                WHERE o.business_id = :bid
                  AND o.status = 'DELIVERED'
                  AND o.delivered_date >= :start AND o.delivered_date <= :end
                GROUP BY MOD(CAST(EXTRACT(DOW FROM o.delivered_date) AS INT) + 6, 7) + 1
                ORDER BY wd
                """
            )
            .setParameter("bid", businessId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getResultList();
    }

    @SuppressWarnings("unchecked")
    public List<?> distanceMetersFromBusiness(
        long businessId,
        double businessLat,
        double businessLon,
        LocalDateTime start,
        LocalDateTime end
    ) {
        return em.createNativeQuery(
                """
                SELECT
                  6371000 * ACOS(
                    LEAST(1.0, GREATEST(-1.0,
                      COS(RADIANS(:bizLat)) * COS(RADIANS(o.destination_latitude))
                      * COS(RADIANS(o.destination_longitude) - RADIANS(:bizLon))
                      + SIN(RADIANS(:bizLat)) * SIN(RADIANS(o.destination_latitude))
                    ))
                  ) AS dist_m
                FROM orders o
                WHERE o.business_id = :bid
                  AND o.status = 'DELIVERED'
                  AND o.delivered_date >= :start AND o.delivered_date <= :end
                  AND o.destination_latitude IS NOT NULL
                  AND o.destination_longitude IS NOT NULL
                """
            )
            .setParameter("bid", businessId)
            .setParameter("bizLat", businessLat)
            .setParameter("bizLon", businessLon)
            .setParameter("start", start)
            .setParameter("end", end)
            .getResultList();
    }

    public long countShiftEventsByType(
        long poolId,
        ShiftReservationEventType eventType,
        LocalDate from,
        LocalDate to
    ) {
        Long n = em.createQuery(
                """
                SELECT COUNT(e) FROM ShiftReservationEvent e
                WHERE e.poolId = :pid
                  AND e.eventType = :eventType
                  AND e.serviceDate >= :from AND e.serviceDate <= :to
                """,
                Long.class
            )
            .setParameter("pid", poolId)
            .setParameter("eventType", eventType)
            .setParameter("from", from)
            .setParameter("to", to)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countRidersCashBlockedInPool(long poolId) {
        Long n = em.createQuery(
                """
                SELECT COUNT(r) FROM Rider r
                WHERE r.pool.id = :pid AND r.cashSettlementBlocked = true
                """,
                Long.class
            )
            .setParameter("pid", poolId)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countComplianceEvents(
        long poolId,
        ComplianceEventCode code,
        LocalDateTime start,
        LocalDateTime end
    ) {
        Long n = em.createQuery(
                """
                SELECT COUNT(e) FROM RiderComplianceEvent e
                WHERE e.pool.id = :pid
                  AND e.code = :code
                  AND e.occurredAt >= :start AND e.occurredAt <= :end
                """,
                Long.class
            )
            .setParameter("pid", poolId)
            .setParameter("code", code)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public BigDecimal sumPenaltiesInPoolBetween(long poolId, LocalDateTime start, LocalDateTime end) {
        BigDecimal sum = em.createQuery(
                """
                SELECT COALESCE(SUM(a.amount), 0) FROM RiderPayAdjustment a
                JOIN a.rider r
                WHERE r.pool.id = :pid
                  AND a.type = :penalty
                  AND a.createdAt >= :start AND a.createdAt <= :end
                """,
                BigDecimal.class
            )
            .setParameter("pid", poolId)
            .setParameter("penalty", RiderPayAdjustmentType.PENALTY)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return sum != null ? sum : BigDecimal.ZERO;
    }

    public long countCancelledBeforeAssignment(long businessId, LocalDateTime start, LocalDateTime end) {
        Long n = em.createQuery(
                """
                SELECT COUNT(o) FROM Order o
                WHERE o.business.id = :bid AND o.status = :st
                  AND o.cancelledDate >= :start AND o.cancelledDate <= :end
                  AND o.assignedDate IS NULL
                """,
                Long.class
            )
            .setParameter("bid", businessId)
            .setParameter("st", OrderStatus.CANCELLED)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countCancelledAfterAssignment(long businessId, LocalDateTime start, LocalDateTime end) {
        Long n = em.createQuery(
                """
                SELECT COUNT(o) FROM Order o
                WHERE o.business.id = :bid AND o.status = :st
                  AND o.cancelledDate >= :start AND o.cancelledDate <= :end
                  AND o.assignedDate IS NOT NULL
                """,
                Long.class
            )
            .setParameter("bid", businessId)
            .setParameter("st", OrderStatus.CANCELLED)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countPeakHourOrdersCreated(long businessId, LocalDateTime start, LocalDateTime end) {
        Number n = (Number) em.createNativeQuery(
                """
                SELECT COUNT(*) FROM orders o
                WHERE o.business_id = :bid
                  AND o.creation_date >= :start AND o.creation_date <= :end
                  AND (
                    EXTRACT(HOUR FROM o.creation_date) BETWEEN 12 AND 13
                    OR EXTRACT(HOUR FROM o.creation_date) BETWEEN 19 AND 21
                  )
                """
            )
            .setParameter("bid", businessId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n.longValue() : 0L;
    }

    public long countPeakHourOrdersAssigned(long businessId, LocalDateTime start, LocalDateTime end) {
        Number n = (Number) em.createNativeQuery(
                """
                SELECT COUNT(*) FROM orders o
                WHERE o.business_id = :bid
                  AND o.creation_date >= :start AND o.creation_date <= :end
                  AND o.assigned_date IS NOT NULL
                  AND (
                    EXTRACT(HOUR FROM o.creation_date) BETWEEN 12 AND 13
                    OR EXTRACT(HOUR FROM o.creation_date) BETWEEN 19 AND 21
                  )
                """
            )
            .setParameter("bid", businessId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n.longValue() : 0L;
    }

    public long countReadyBacklog(long poolId) {
        Long n = em.createQuery(
                """
                SELECT COUNT(o) FROM Order o JOIN o.business b
                WHERE o.status = :st AND b.pool.id = :pid
                """,
                Long.class
            )
            .setParameter("st", OrderStatus.READY)
            .setParameter("pid", poolId)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countGeocodeFailedByPoolBetween(long poolId, LocalDateTime start, LocalDateTime end) {
        Long n = em.createQuery(
                """
                SELECT COUNT(o) FROM Order o JOIN o.business b
                WHERE b.pool.id = :pid
                  AND o.geocodeFailed = true
                  AND o.creationDate >= :start AND o.creationDate <= :end
                """,
                Long.class
            )
            .setParameter("pid", poolId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> ordersByHourForPool(long poolId, LocalDateTime start, LocalDateTime end) {
        return em.createNativeQuery(
                """
                SELECT EXTRACT(HOUR FROM o.delivered_date) AS h, COUNT(*) AS c
                FROM orders o
                JOIN businesses b ON b.id = o.business_id
                WHERE b.pool_id = :pid
                  AND o.status = 'DELIVERED'
                  AND o.delivered_date >= :start AND o.delivered_date <= :end
                GROUP BY EXTRACT(HOUR FROM o.delivered_date)
                ORDER BY h
                """
            )
            .setParameter("pid", poolId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getResultList();
    }

    public long countRidersActiveInPool(long poolId) {
        Long n = em.createQuery(
                """
                SELECT COUNT(r) FROM Rider r
                WHERE r.pool.id = :pid AND r.active = true
                """,
                Long.class
            )
            .setParameter("pid", poolId)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countRidersOnShiftNow(long poolId, LocalDateTime now) {
        Long n = em.createQuery(
                """
                SELECT COUNT(DISTINCT r.rider.id) FROM ShiftReservation r
                JOIN r.slot s
                WHERE s.pool.id = :pid
                  AND r.checkedInAt IS NOT NULL
                  AND r.checkedInAt <= :now
                """,
                Long.class
            )
            .setParameter("pid", poolId)
            .setParameter("now", now)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countBusinessesInPool(long poolId) {
        Long n = em.createQuery(
                "SELECT COUNT(b) FROM Business b WHERE b.pool.id = :pid AND b.active = true",
                Long.class
            )
            .setParameter("pid", poolId)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countJoinRequestsByStatus(long poolId, PoolJoinRequestStatus status) {
        Long n = em.createQuery(
                """
                SELECT COUNT(r) FROM PoolJoinRequest r
                WHERE r.pool.id = :pid AND r.status = :status
                """,
                Long.class
            )
            .setParameter("pid", poolId)
            .setParameter("status", status)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countComplianceEventsByPool(
        long poolId,
        ComplianceEventCode code,
        LocalDateTime start,
        LocalDateTime end
    ) {
        return countComplianceEvents(poolId, code, start, end);
    }

    public long countOrdersOutsideRadius(
        long poolId,
        double centerLat,
        double centerLon,
        int radiusMeters,
        LocalDateTime start,
        LocalDateTime end
    ) {
        Number n = (Number) em.createNativeQuery(
                """
                SELECT COUNT(*) FROM orders o
                JOIN businesses b ON b.id = o.business_id
                WHERE b.pool_id = :pid
                  AND o.creation_date >= :start AND o.creation_date <= :end
                  AND o.destination_latitude IS NOT NULL
                  AND o.destination_longitude IS NOT NULL
                  AND (
                    6371000 * ACOS(
                      LEAST(1.0, GREATEST(-1.0,
                        COS(RADIANS(:centerLat)) * COS(RADIANS(o.destination_latitude))
                        * COS(RADIANS(o.destination_longitude) - RADIANS(:centerLon))
                        + SIN(RADIANS(:centerLat)) * SIN(RADIANS(o.destination_latitude))
                      ))
                    )
                  ) > :radius
                """
            )
            .setParameter("pid", poolId)
            .setParameter("centerLat", centerLat)
            .setParameter("centerLon", centerLon)
            .setParameter("radius", radiusMeters)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n.longValue() : 0L;
    }

    public long countPendingSettlementsForBusiness(long businessId) {
        Long n = em.createQuery(
                """
                SELECT COUNT(p) FROM Payment p
                WHERE p.business.id = :bid
                  AND p.type = :settlementType
                  AND p.status = :pendingStatus
                """,
                Long.class
            )
            .setParameter("bid", businessId)
            .setParameter("settlementType", PaymentType.CASH_SETTLED)
            .setParameter("pendingStatus", PaymentStatus.PENDING)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public List<Double> totalDeliveryDurationsMinutesForPool(long poolId, LocalDateTime start, LocalDateTime end) {
        return durationMinutesForPool(
            poolId,
            start,
            end,
            "o.delivered_date IS NOT NULL AND o.creation_date IS NOT NULL",
            minutesBetween("o.delivered_date", "o.creation_date")
        );
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> businessQualityAggregates(long poolId, LocalDateTime start, LocalDateTime end) {
        return em.createNativeQuery(
                """
                SELECT
                  b.id,
                  b.name,
                  COALESCE(SUM(CASE WHEN o.status = 'DELIVERED'
                    AND o.delivered_date >= :start AND o.delivered_date <= :end THEN 1 ELSE 0 END), 0) AS delivered,
                  COALESCE(SUM(CASE WHEN o.status = 'CANCELLED'
                    AND o.cancelled_date >= :start AND o.cancelled_date <= :end THEN 1 ELSE 0 END), 0) AS cancelled,
                  COALESCE(SUM(CASE WHEN o.geocode_failed = true
                    AND o.creation_date >= :start AND o.creation_date <= :end THEN 1 ELSE 0 END), 0) AS geocode_failed
                FROM businesses b
                LEFT JOIN orders o ON o.business_id = b.id
                WHERE b.pool_id = :pid AND b.active = true
                GROUP BY b.id, b.name
                ORDER BY delivered DESC, b.name
                """
            )
            .setParameter("pid", poolId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getResultList();
    }

    public long countAbandonedByBusiness(long businessId, LocalDateTime start, LocalDateTime end) {
        Long n = em.createQuery(
                """
                SELECT COUNT(a) FROM RiderPayAdjustment a
                JOIN a.order o
                WHERE o.business.id = :bid
                  AND a.code = :abandonedCode
                  AND a.createdAt >= :start AND a.createdAt <= :end
                """,
                Long.class
            )
            .setParameter("bid", businessId)
            .setParameter("abandonedCode", RiderPayAdjustmentCode.ORDER_ABANDONED)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countPendingCompensationCycles(long poolId) {
        Long n = em.createQuery(
                """
                SELECT COUNT(c) FROM CashCompensationCycle c
                WHERE c.pool.id = :pid
                  AND c.status IN :openStatuses
                """,
                Long.class
            )
            .setParameter("pid", poolId)
            .setParameter(
                "openStatuses",
                List.of(CashCompensationCycleStatus.AWAITING_INBOUND, CashCompensationCycleStatus.AWAITING_OUTBOUND)
            )
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public long countComplianceEventsForBusiness(
        long businessId,
        ComplianceEventCode code,
        LocalDateTime start,
        LocalDateTime end
    ) {
        Long n = em.createQuery(
                """
                SELECT COUNT(e) FROM RiderComplianceEvent e
                WHERE e.business.id = :bid
                  AND e.code = :code
                  AND e.occurredAt >= :start AND e.occurredAt <= :end
                """,
                Long.class
            )
            .setParameter("bid", businessId)
            .setParameter("code", code)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    @SuppressWarnings("unchecked")
    private List<Double> durationMinutesForPool(
        long poolId,
        LocalDateTime start,
        LocalDateTime end,
        String extraPredicate,
        String diffExpression
    ) {
        String sql = """
            SELECT %s AS minutes
            FROM orders o
            JOIN businesses b ON b.id = o.business_id
            WHERE b.pool_id = :pid
              AND o.status = 'DELIVERED'
              AND o.delivered_date >= :start AND o.delivered_date <= :end
              AND %s
            """.formatted(diffExpression, extraPredicate);
        List<Number> rows = em.createNativeQuery(sql)
            .setParameter("pid", poolId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getResultList();
        return rows.stream()
            .map(Number::doubleValue)
            .filter(v -> v >= 0)
            .toList();
    }

    private long countByBusinessStatusDateField(
        long businessId,
        OrderStatus status,
        String dateField,
        LocalDateTime start,
        LocalDateTime end
    ) {
        String jpql = switch (dateField) {
            case "deliveredDate" -> """
                SELECT COUNT(o) FROM Order o
                WHERE o.business.id = :bid AND o.status = :st
                  AND o.deliveredDate >= :start AND o.deliveredDate <= :end
                """;
            case "cancelledDate" -> """
                SELECT COUNT(o) FROM Order o
                WHERE o.business.id = :bid AND o.status = :st
                  AND o.cancelledDate >= :start AND o.cancelledDate <= :end
                """;
            default -> throw new IllegalArgumentException("Unsupported date field: " + dateField);
        };
        Long n = em.createQuery(jpql, Long.class)
            .setParameter("bid", businessId)
            .setParameter("st", status)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    @SuppressWarnings("unchecked")
    private List<Double> durationMinutes(
        long businessId,
        LocalDateTime start,
        LocalDateTime end,
        String extraPredicate,
        String diffExpression
    ) {
        String sql = """
            SELECT %s AS minutes
            FROM orders o
            WHERE o.business_id = :bid
              AND o.status = 'DELIVERED'
              AND o.delivered_date >= :start AND o.delivered_date <= :end
              AND %s
            """.formatted(diffExpression, extraPredicate);
        List<Number> rows = em.createNativeQuery(sql)
            .setParameter("bid", businessId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getResultList();
        return rows.stream()
            .map(Number::doubleValue)
            .filter(v -> v >= 0)
            .toList();
    }
}
