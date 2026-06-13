package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class BusinessJpaDao {

    @PersistenceContext
    private EntityManager em;

    public Optional<Business> findById(long id) {
        List<Business> found = em.createQuery(
                "SELECT DISTINCT b FROM Business b LEFT JOIN FETCH b.pool WHERE b.id = :id",
                Business.class
            )
            .setParameter("id", id)
            .getResultList();
        if (found.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(found.get(0));
    }

    public void create(Business business){
        em.persist(business);
    }


    public void modify(Business business, String name, String email, String phone, String address,
                       Boolean active, Double latitude, Double longitude, Pool pool) {
        business.setName(name);
        business.setAddress(address);
        business.setEmail(email);
        business.setPhone(phone);
        if (active != null) {
            business.setActive(active);
        }
        if (latitude != null) {
            business.setLatitude(latitude);
        }
        if (longitude != null) {
            business.setLongitude(longitude);
        }
        business.setPool(pool);
    }

    public List<Long> findIdsByAuthUserId(String authUserId) {
        if (authUserId == null || authUserId.isBlank()) {
            return List.of();
        }
        return em.createQuery("SELECT b.id FROM Business b WHERE b.authUserId = :uid ORDER BY b.id ASC", Long.class)
            .setParameter("uid", authUserId)
            .getResultList();
    }

    public List<Long> findIdsByAdminAuthUserId(String authUserId) {
        if (authUserId == null || authUserId.isBlank()) {
            return List.of();
        }
        return em.createQuery(
                "SELECT b.id FROM Business b WHERE b.pool.adminAuthUserId = :uid ORDER BY b.id ASC",
                Long.class
            )
            .setParameter("uid", authUserId)
            .getResultList();
    }

    public List<Business> findByAuthUserId(String authUserId) {
        if (authUserId == null || authUserId.isBlank()) {
            return List.of();
        }
        return em.createQuery(
                "SELECT DISTINCT b FROM Business b LEFT JOIN FETCH b.pool WHERE b.authUserId = :uid ORDER BY b.id ASC",
                Business.class
            )
            .setParameter("uid", authUserId)
            .getResultList();
    }

    public boolean existsByAuthUserId(String authUserId) {
        if (authUserId == null || authUserId.isBlank()) {
            return false;
        }
        Long count = em.createQuery(
                "SELECT COUNT(b) FROM Business b WHERE b.authUserId = :uid",
                Long.class
            )
            .setParameter("uid", authUserId)
            .getSingleResult();
        return count != null && count > 0;
    }

    public List<Business> getAll(int offset, int limit){
        Query nativeQuery = em.createNativeQuery("""
            SELECT b.id FROM businesses b
        """);

        TypedQuery<Business> query = em.createQuery(
            "SELECT DISTINCT b FROM Business b LEFT JOIN FETCH b.pool WHERE b.id IN :idList ORDER BY b.id ASC",
            Business.class
        );

        return DaoUtils.paginatedQuery(em, nativeQuery, query, offset, limit);
    }

    public long countByPoolId(long poolId) {
        Long n = em.createQuery("SELECT COUNT(b) FROM Business b WHERE b.pool.id = :pid", Long.class)
            .setParameter("pid", poolId)
            .getSingleResult();
        return n != null ? n : 0;
    }

    public List<Business> findByPoolIdOrdered(long poolId) {
        return em.createQuery(
                "SELECT b FROM Business b WHERE b.pool.id = :pid ORDER BY LOWER(b.name) ASC",
                Business.class
            )
            .setParameter("pid", poolId)
            .getResultList();
    }

}
