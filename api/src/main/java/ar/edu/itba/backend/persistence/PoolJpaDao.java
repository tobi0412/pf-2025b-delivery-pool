package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.Pool;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class PoolJpaDao {

    @PersistenceContext
    private EntityManager em;

    public Pool create(Pool pool) {
        em.persist(pool);
        return pool;
    }

    public Optional<Pool> findById(long id) {
        return Optional.ofNullable(em.find(Pool.class, id));
    }

    public List<Pool> findAll(int offset, int limit) {
        Query nativeQuery = em.createNativeQuery("SELECT p.id FROM pools p ORDER BY p.id ASC");
        TypedQuery<Pool> query = em.createQuery("SELECT p FROM Pool p WHERE p.id IN :idList ORDER BY p.id ASC", Pool.class);
        return DaoUtils.paginatedQuery(em, nativeQuery, query, offset, limit);
    }

    public List<Pool> findByAdminAuthUserId(String authUserId, int limit) {
        if (authUserId == null || authUserId.isBlank()) {
            return List.of();
        }
        return em.createQuery(
                "SELECT p FROM Pool p WHERE p.adminAuthUserId = :uid ORDER BY p.id ASC",
                Pool.class
            )
            .setParameter("uid", authUserId)
            .setMaxResults(limit)
            .getResultList();
    }

    public List<Pool> findDiscoverable(int limit) {
        return em.createQuery(
                """
                SELECT p FROM Pool p
                WHERE p.active = true AND p.openForRequests = true
                ORDER BY p.id ASC
                """,
                Pool.class
            )
            .setMaxResults(limit)
            .getResultList();
    }

    public Pool merge(Pool pool) {
        return em.merge(pool);
    }

    public List<Pool> findActivePoolsForDailyCompensation(int limit) {
        return em.createQuery(
                """
                SELECT p FROM Pool p
                WHERE p.active = true
                ORDER BY p.id ASC
                """,
                Pool.class
            )
            .setMaxResults(limit)
            .getResultList();
    }
}
