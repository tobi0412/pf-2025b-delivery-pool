package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.PoolShiftSlot;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class PoolShiftSlotJpaDao {

    @PersistenceContext
    private EntityManager em;

    public PoolShiftSlot save(PoolShiftSlot slot) {
        em.persist(slot);
        return slot;
    }

    public PoolShiftSlot merge(PoolShiftSlot slot) {
        return em.merge(slot);
    }

    public Optional<PoolShiftSlot> findById(long id) {
        List<PoolShiftSlot> rows = em.createQuery(
                "SELECT s FROM PoolShiftSlot s JOIN FETCH s.pool WHERE s.id = :id",
                PoolShiftSlot.class
            )
            .setParameter("id", id)
            .setMaxResults(1)
            .getResultList();
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.getFirst());
    }

    public List<PoolShiftSlot> findByPoolId(long poolId) {
        return em.createQuery(
                "SELECT s FROM PoolShiftSlot s WHERE s.pool.id = :poolId",
                PoolShiftSlot.class
            )
            .setParameter("poolId", poolId)
            .getResultList();
    }

    public void deleteById(long id) {
        PoolShiftSlot slot = em.find(PoolShiftSlot.class, id);
        if (slot != null) {
            em.remove(slot);
        }
    }
}
