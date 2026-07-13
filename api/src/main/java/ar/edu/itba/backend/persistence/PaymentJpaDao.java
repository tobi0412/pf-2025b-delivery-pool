package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.PaymentType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
public class PaymentJpaDao {

    private static final String SETTLED_CONFIRMED_FILTER =
        " AND (p.type <> ar.edu.itba.backend.model.PaymentType.CASH_SETTLED OR p.status = :confirmedStatus)";

    private static final String PENDING_CASH_SETTLEMENT_PREDICATE =
        "p.type = :t AND p.status = :st";

    @PersistenceContext
    private EntityManager em;

    public Payment create(Payment payment) {
        em.persist(payment);
        return payment;
    }

    public Optional<Payment> findById(long id) {
        return Optional.ofNullable(em.find(Payment.class, id));
    }

    public boolean existsByOrderIdAndType(long orderId, PaymentType type) {
        Long count = em.createQuery(
                "SELECT COUNT(p) FROM Payment p WHERE p.order.id = :oid AND p.type = :t",
                Long.class
            )
            .setParameter("oid", orderId)
            .setParameter("t", type)
            .getSingleResult();
        return count != null && count > 0;
    }

    public BigDecimal sumAmountInPoolByTypeAndPeriod(
        PaymentType type,
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        String jpql =
            "SELECT COALESCE(SUM(p.amount), 0) FROM Payment p JOIN p.business b WHERE p.type = :t "
                + "AND b.pool.id = :pid AND p.createdAt >= :start AND p.createdAt <= :end"
                + SETTLED_CONFIRMED_FILTER;
        BigDecimal v = em.createQuery(jpql, BigDecimal.class)
            .setParameter("t", type)
            .setParameter("pid", poolId)
            .setParameter("start", periodStart)
            .setParameter("end", periodEnd)
            .setParameter("confirmedStatus", PaymentStatus.CONFIRMED)
            .getSingleResult();
        return v != null ? v : BigDecimal.ZERO;
    }

    public Map<Long, BigDecimal> sumAmountByRiderGroupedInPoolPeriod(
        PaymentType type,
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        String jpql =
            """
            SELECT p.rider.id, COALESCE(SUM(p.amount), 0) FROM Payment p JOIN p.business b
            WHERE p.type = :t AND b.pool.id = :pid
              AND p.createdAt >= :start AND p.createdAt <= :end
              AND p.rider IS NOT NULL
            """
            + SETTLED_CONFIRMED_FILTER
            + " GROUP BY p.rider.id";
        List<Object[]> rows = em.createQuery(jpql, Object[].class)
            .setParameter("t", type)
            .setParameter("pid", poolId)
            .setParameter("start", periodStart)
            .setParameter("end", periodEnd)
            .setParameter("confirmedStatus", PaymentStatus.CONFIRMED)
            .getResultList();
        Map<Long, BigDecimal> totals = new HashMap<>();
        for (Object[] row : rows) {
            Long riderId = (Long) row[0];
            BigDecimal amount = row[1] instanceof BigDecimal b ? b : BigDecimal.ZERO;
            totals.put(riderId, amount != null ? amount : BigDecimal.ZERO);
        }
        return totals;
    }

    public List<Payment> findByRiderId(long riderId, int limit) {
        return em.createQuery("SELECT p FROM Payment p WHERE p.rider.id = :rid ORDER BY p.createdAt DESC", Payment.class)
            .setParameter("rid", riderId)
            .setMaxResults(limit)
            .getResultList();
    }

    public List<Payment> findCashSettlementsByRiderId(long riderId, int limit) {
        return em.createQuery(
                "SELECT p FROM Payment p WHERE p.rider.id = :rid AND p.type = :t ORDER BY p.createdAt DESC",
                Payment.class
            )
            .setParameter("rid", riderId)
            .setParameter("t", PaymentType.CASH_SETTLED)
            .setMaxResults(limit)
            .getResultList();
    }

    public Optional<Payment> findPendingCashSettlementByRiderId(long riderId) {
        List<Payment> list = em.createQuery(
                "SELECT p FROM Payment p WHERE p.rider.id = :rid AND " + PENDING_CASH_SETTLEMENT_PREDICATE,
                Payment.class
            )
            .setParameter("rid", riderId)
            .setParameter("t", PaymentType.CASH_SETTLED)
            .setParameter("st", PaymentStatus.PENDING)
            .setMaxResults(1)
            .getResultList();
        return list.isEmpty() ? Optional.empty() : Optional.of(list.get(0));
    }

    public BigDecimal sumPendingCashSettlementByRiderId(long riderId) {
        BigDecimal v = em.createQuery(
                "SELECT COALESCE(SUM(p.amount), 0) FROM Payment p WHERE p.rider.id = :rid AND "
                    + PENDING_CASH_SETTLEMENT_PREDICATE,
                BigDecimal.class
            )
            .setParameter("rid", riderId)
            .setParameter("t", PaymentType.CASH_SETTLED)
            .setParameter("st", PaymentStatus.PENDING)
            .getSingleResult();
        return v != null ? v : BigDecimal.ZERO;
    }

    public List<Payment> findPendingCashSettlementsByBusinessId(long businessId) {
        return em.createQuery(
                "SELECT p FROM Payment p WHERE p.business.id = :bid AND "
                    + PENDING_CASH_SETTLEMENT_PREDICATE
                    + " ORDER BY p.createdAt ASC",
                Payment.class
            )
            .setParameter("bid", businessId)
            .setParameter("t", PaymentType.CASH_SETTLED)
            .setParameter("st", PaymentStatus.PENDING)
            .getResultList();
    }

    public List<Payment> findPendingCashSettlementsByPoolId(long poolId) {
        return em.createQuery(
                "SELECT p FROM Payment p JOIN p.business b WHERE b.pool.id = :pid AND "
                    + PENDING_CASH_SETTLEMENT_PREDICATE
                    + " ORDER BY p.createdAt ASC",
                Payment.class
            )
            .setParameter("pid", poolId)
            .setParameter("t", PaymentType.CASH_SETTLED)
            .setParameter("st", PaymentStatus.PENDING)
            .getResultList();
    }

    public BigDecimal sumAmountByRiderAndTypeInPeriod(
        PaymentType type,
        long riderId,
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        String jpql =
            """
            SELECT COALESCE(SUM(p.amount), 0) FROM Payment p JOIN p.business b
            WHERE p.type = :t AND p.rider.id = :rid AND b.pool.id = :pid
              AND p.createdAt >= :start AND p.createdAt <= :end
            """
            + SETTLED_CONFIRMED_FILTER;
        BigDecimal v = em.createQuery(jpql, BigDecimal.class)
            .setParameter("t", type)
            .setParameter("rid", riderId)
            .setParameter("pid", poolId)
            .setParameter("start", periodStart)
            .setParameter("end", periodEnd)
            .setParameter("confirmedStatus", PaymentStatus.CONFIRMED)
            .getSingleResult();
        return v != null ? v : BigDecimal.ZERO;
    }

    public List<Object[]> sumCollectedByBusinessForRider(long riderId, long poolId) {
        return em.createQuery(
                """
                SELECT p.business.id, COALESCE(SUM(p.amount), 0)
                FROM Payment p JOIN p.business b
                WHERE p.type = :t AND p.rider.id = :rid AND b.pool.id = :pid
                GROUP BY p.business.id
                """,
                Object[].class
            )
            .setParameter("t", PaymentType.CASH_COLLECTED)
            .setParameter("rid", riderId)
            .setParameter("pid", poolId)
            .getResultList();
    }

    public List<Object[]> sumSettledConfirmedByBusinessForRider(long riderId, long poolId) {
        return em.createQuery(
                """
                SELECT p.business.id, COALESCE(SUM(p.amount), 0)
                FROM Payment p JOIN p.business b
                WHERE p.type = :t AND p.rider.id = :rid AND b.pool.id = :pid AND p.status = :st
                GROUP BY p.business.id
                """,
                Object[].class
            )
            .setParameter("t", PaymentType.CASH_SETTLED)
            .setParameter("rid", riderId)
            .setParameter("pid", poolId)
            .setParameter("st", PaymentStatus.CONFIRMED)
            .getResultList();
    }

    public List<Object[]> sumCollectedByBusinessInPoolPeriod(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        return em.createQuery(
                """
                SELECT p.business.id, COALESCE(SUM(p.amount), 0)
                FROM Payment p JOIN p.business b
                WHERE p.type = :t AND b.pool.id = :pid
                  AND p.createdAt >= :start AND p.createdAt <= :end
                GROUP BY p.business.id
                """,
                Object[].class
            )
            .setParameter("t", PaymentType.CASH_COLLECTED)
            .setParameter("pid", poolId)
            .setParameter("start", periodStart)
            .setParameter("end", periodEnd)
            .getResultList();
    }

    public List<Object[]> sumSettledConfirmedByBusinessInPoolPeriod(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        return em.createQuery(
                """
                SELECT p.business.id, COALESCE(SUM(p.amount), 0)
                FROM Payment p JOIN p.business b
                WHERE p.type = :t AND b.pool.id = :pid AND p.status = :st
                  AND p.createdAt >= :start AND p.createdAt <= :end
                GROUP BY p.business.id
                """,
                Object[].class
            )
            .setParameter("t", PaymentType.CASH_SETTLED)
            .setParameter("pid", poolId)
            .setParameter("st", PaymentStatus.CONFIRMED)
            .setParameter("start", periodStart)
            .setParameter("end", periodEnd)
            .getResultList();
    }

    public long countRejectedCashSettlementsByRiderSince(long riderId, LocalDateTime since) {
        Long n = em.createQuery(
                """
                SELECT COUNT(p) FROM Payment p
                WHERE p.rider.id = :rid AND p.type = :t AND p.status = :st
                  AND p.rejectedAt IS NOT NULL AND p.rejectedAt >= :since
                """,
                Long.class
            )
            .setParameter("rid", riderId)
            .setParameter("t", PaymentType.CASH_SETTLED)
            .setParameter("st", PaymentStatus.REJECTED)
            .setParameter("since", since)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public boolean existsOpenCashSettlementAtBusiness(long riderId, long businessId) {
        Long count = em.createQuery(
                """
                SELECT COUNT(p) FROM Payment p
                WHERE p.rider.id = :rid AND p.business.id = :bid
                  AND p.type = :t AND p.status IN (:pending, :confirmed)
                """,
                Long.class
            )
            .setParameter("rid", riderId)
            .setParameter("bid", businessId)
            .setParameter("t", PaymentType.CASH_SETTLED)
            .setParameter("pending", PaymentStatus.PENDING)
            .setParameter("confirmed", PaymentStatus.CONFIRMED)
            .getSingleResult();
        return count != null && count > 0;
    }
}
