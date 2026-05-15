package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.PoolInvitation;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public class PoolInvitationJpaDao {

    @PersistenceContext
    private EntityManager em;

    public PoolInvitation save(PoolInvitation invitation) {
        em.persist(invitation);
        return invitation;
    }

    public Optional<PoolInvitation> findByToken(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        return em.createQuery(
                "SELECT i FROM PoolInvitation i JOIN FETCH i.pool WHERE i.token = :t",
                PoolInvitation.class
            )
            .setParameter("t", token.trim())
            .getResultStream()
            .findFirst();
    }

    public PoolInvitation merge(PoolInvitation invitation) {
        return em.merge(invitation);
    }
}
