package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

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

    @SuppressWarnings("unchecked")
    public List<Payment> findByRiderId(long riderId, int limit) {
        return em.createQuery("SELECT p FROM Payment p WHERE p.rider.id = :rid ORDER BY p.createdAt DESC", Payment.class)
            .setParameter("rid", riderId)
            .setMaxResults(limit)
            .getResultList();
    }
}
