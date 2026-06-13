package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.AdminProfile;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public class AdminProfileJpaDao {

    @PersistenceContext
    private EntityManager em;

    public AdminProfile create(AdminProfile profile) {
        em.persist(profile);
        return profile;
    }

    public AdminProfile merge(AdminProfile profile) {
        return em.merge(profile);
    }

    public Optional<AdminProfile> findByAuthUserId(String authUserId) {
        if (authUserId == null || authUserId.isBlank()) {
            return Optional.empty();
        }
        return em.createQuery(
                "SELECT p FROM AdminProfile p WHERE p.authUserId = :uid",
                AdminProfile.class
            )
            .setParameter("uid", authUserId)
            .getResultList()
            .stream()
            .findFirst();
    }
}
