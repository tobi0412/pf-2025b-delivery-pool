package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.BusinessServicePayment;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class BusinessServicePaymentJpaDao {

    @PersistenceContext
    private EntityManager em;

    public void create(BusinessServicePayment payment) {
        em.persist(payment);
    }

    public BusinessServicePayment merge(BusinessServicePayment payment) {
        return em.merge(payment);
    }

    public Optional<BusinessServicePayment> findByLiquidationIdAndBusinessId(long liquidationId, long businessId) {
        return em.createQuery(
            """
                SELECT p FROM BusinessServicePayment p
                JOIN FETCH p.business b
                JOIN FETCH p.liquidation l
                WHERE l.id = :liquidationId AND b.id = :businessId
                """,
            BusinessServicePayment.class
        )
            .setParameter("liquidationId", liquidationId)
            .setParameter("businessId", businessId)
            .getResultStream()
            .findFirst();
    }

    public List<BusinessServicePayment> findByLiquidationId(long liquidationId) {
        return em.createQuery(
            """
                SELECT p FROM BusinessServicePayment p
                JOIN FETCH p.business b
                JOIN FETCH p.liquidation l
                WHERE l.id = :liquidationId
                ORDER BY b.name
                """,
            BusinessServicePayment.class
        )
            .setParameter("liquidationId", liquidationId)
            .getResultList();
    }

    public Optional<BusinessServicePayment> findById(long id) {
        return em.createQuery(
            """
                SELECT p FROM BusinessServicePayment p
                JOIN FETCH p.business b
                JOIN FETCH p.liquidation l
                WHERE p.id = :id
                """,
            BusinessServicePayment.class
        )
            .setParameter("id", id)
            .getResultStream()
            .findFirst();
    }
}
