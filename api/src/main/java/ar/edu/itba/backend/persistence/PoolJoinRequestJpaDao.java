package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.PoolJoinRequest;
import ar.edu.itba.backend.model.PoolJoinRequestStatus;
import ar.edu.itba.backend.model.PoolJoinRequesterType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class PoolJoinRequestJpaDao {

    @PersistenceContext
    private EntityManager em;

    public PoolJoinRequest save(PoolJoinRequest request) {
        em.persist(request);
        return request;
    }

    public PoolJoinRequest merge(PoolJoinRequest request) {
        return em.merge(request);
    }

    public Optional<PoolJoinRequest> findById(long id) {
        return Optional.ofNullable(em.find(PoolJoinRequest.class, id));
    }

    public Optional<PoolJoinRequest> findByIdAndPoolId(long id, long poolId) {
        var list = em.createQuery(
                """
                SELECT r FROM PoolJoinRequest r
                JOIN FETCH r.pool
                LEFT JOIN FETCH r.rider
                LEFT JOIN FETCH r.business
                WHERE r.id = :id AND r.pool.id = :poolId
                """,
                PoolJoinRequest.class
            )
            .setParameter("id", id)
            .setParameter("poolId", poolId)
            .setMaxResults(1)
            .getResultList();
        return list.isEmpty() ? Optional.empty() : Optional.of(list.get(0));
    }

    public boolean existsPendingForRider(long poolId, long riderId) {
        Long count = em.createQuery(
                """
                SELECT COUNT(r) FROM PoolJoinRequest r
                WHERE r.pool.id = :poolId AND r.rider.id = :riderId
                  AND r.status = :pending
                """,
                Long.class
            )
            .setParameter("poolId", poolId)
            .setParameter("riderId", riderId)
            .setParameter("pending", PoolJoinRequestStatus.PENDING)
            .getSingleResult();
        return count != null && count > 0;
    }

    public boolean existsPendingForBusiness(long poolId, long businessId) {
        Long count = em.createQuery(
                """
                SELECT COUNT(r) FROM PoolJoinRequest r
                WHERE r.pool.id = :poolId AND r.business.id = :businessId
                  AND r.status = :pending
                """,
                Long.class
            )
            .setParameter("poolId", poolId)
            .setParameter("businessId", businessId)
            .setParameter("pending", PoolJoinRequestStatus.PENDING)
            .getSingleResult();
        return count != null && count > 0;
    }

    public Optional<PoolJoinRequest> findActiveForRider(long poolId, long riderId) {
        return findLatestForRider(poolId, riderId, List.of(
            PoolJoinRequestStatus.PENDING,
            PoolJoinRequestStatus.ACCEPTED
        ));
    }

    public Optional<PoolJoinRequest> findActiveForBusiness(long poolId, long businessId) {
        return findLatestForBusiness(poolId, businessId, List.of(
            PoolJoinRequestStatus.PENDING,
            PoolJoinRequestStatus.ACCEPTED
        ));
    }

    public List<PoolJoinRequest> findByPoolId(long poolId, int limit) {
        return em.createQuery(
                """
                SELECT r FROM PoolJoinRequest r
                LEFT JOIN FETCH r.rider
                LEFT JOIN FETCH r.business
                WHERE r.pool.id = :poolId
                ORDER BY r.createdAt DESC
                """,
                PoolJoinRequest.class
            )
            .setParameter("poolId", poolId)
            .setMaxResults(limit)
            .getResultList();
    }

    public List<PoolJoinRequest> findByRiderId(long riderId, int limit) {
        return em.createQuery(
                """
                SELECT r FROM PoolJoinRequest r
                JOIN FETCH r.pool
                WHERE r.rider.id = :riderId
                ORDER BY r.createdAt DESC
                """,
                PoolJoinRequest.class
            )
            .setParameter("riderId", riderId)
            .setMaxResults(limit)
            .getResultList();
    }

    public List<PoolJoinRequest> findByBusinessId(long businessId, int limit) {
        return em.createQuery(
                """
                SELECT r FROM PoolJoinRequest r
                JOIN FETCH r.pool
                WHERE r.business.id = :businessId
                ORDER BY r.createdAt DESC
                """,
                PoolJoinRequest.class
            )
            .setParameter("businessId", businessId)
            .setMaxResults(limit)
            .getResultList();
    }

    public Optional<PoolJoinRequest> findAcceptedForRider(long poolId, long riderId, long requestId) {
        var list = em.createQuery(
                """
                SELECT r FROM PoolJoinRequest r
                JOIN FETCH r.pool
                WHERE r.id = :requestId AND r.pool.id = :poolId AND r.rider.id = :riderId
                  AND r.status = :accepted
                """,
                PoolJoinRequest.class
            )
            .setParameter("requestId", requestId)
            .setParameter("poolId", poolId)
            .setParameter("riderId", riderId)
            .setParameter("accepted", PoolJoinRequestStatus.ACCEPTED)
            .setMaxResults(1)
            .getResultList();
        return list.isEmpty() ? Optional.empty() : Optional.of(list.get(0));
    }

    private Optional<PoolJoinRequest> findLatestForRider(
        long poolId,
        long riderId,
        List<PoolJoinRequestStatus> statuses
    ) {
        var list = em.createQuery(
                """
                SELECT r FROM PoolJoinRequest r
                WHERE r.pool.id = :poolId AND r.rider.id = :riderId AND r.status IN :statuses
                ORDER BY r.createdAt DESC
                """,
                PoolJoinRequest.class
            )
            .setParameter("poolId", poolId)
            .setParameter("riderId", riderId)
            .setParameter("statuses", statuses)
            .setMaxResults(1)
            .getResultList();
        return list.isEmpty() ? Optional.empty() : Optional.of(list.get(0));
    }

    private Optional<PoolJoinRequest> findLatestForBusiness(
        long poolId,
        long businessId,
        List<PoolJoinRequestStatus> statuses
    ) {
        var list = em.createQuery(
                """
                SELECT r FROM PoolJoinRequest r
                WHERE r.pool.id = :poolId AND r.business.id = :businessId AND r.status IN :statuses
                ORDER BY r.createdAt DESC
                """,
                PoolJoinRequest.class
            )
            .setParameter("poolId", poolId)
            .setParameter("businessId", businessId)
            .setParameter("statuses", statuses)
            .setMaxResults(1)
            .getResultList();
        return list.isEmpty() ? Optional.empty() : Optional.of(list.get(0));
    }
}
