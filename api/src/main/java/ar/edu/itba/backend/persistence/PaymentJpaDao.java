package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public class PaymentJpaDao {

    @PersistenceContext
    private EntityManager em;

    public Payment create(Payment payment) {
        em.persist(payment);
        return payment;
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
        BigDecimal v = em.createQuery(
                "SELECT COALESCE(SUM(p.amount), 0) FROM Payment p JOIN p.business b WHERE p.type = :t "
                    + "AND b.pool.id = :pid AND p.createdAt >= :start AND p.createdAt <= :end",
                BigDecimal.class
            )
            .setParameter("t", type)
            .setParameter("pid", poolId)
            .setParameter("start", periodStart)
            .setParameter("end", periodEnd)
            .getSingleResult();
        return v != null ? v : BigDecimal.ZERO;
    }

    public List<Payment> findByRiderId(long riderId, int limit) {
        return em.createQuery("SELECT p FROM Payment p WHERE p.rider.id = :rid ORDER BY p.createdAt DESC", Payment.class)
            .setParameter("rid", riderId)
            .setMaxResults(limit)
            .getResultList();
    }

    public BigDecimal sumAmountByRiderAndTypeInPeriod(
        PaymentType type,
        long riderId,
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        BigDecimal v = em.createQuery(
                """
                SELECT COALESCE(SUM(p.amount), 0) FROM Payment p JOIN p.business b
                WHERE p.type = :t AND p.rider.id = :rid AND b.pool.id = :pid
                  AND p.createdAt >= :start AND p.createdAt <= :end
                """,
                BigDecimal.class
            )
            .setParameter("t", type)
            .setParameter("rid", riderId)
            .setParameter("pid", poolId)
            .setParameter("start", periodStart)
            .setParameter("end", periodEnd)
            .getSingleResult();
        return v != null ? v : BigDecimal.ZERO;
    }
}
