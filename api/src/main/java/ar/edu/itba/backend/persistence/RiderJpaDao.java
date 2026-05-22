package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class RiderJpaDao {

    @PersistenceContext
    private EntityManager em;

    public Optional<Rider> findById(long id) {
        List<Rider> found = em.createQuery(
                "SELECT DISTINCT r FROM Rider r LEFT JOIN FETCH r.pool WHERE r.id = :id",
                Rider.class
            )
            .setParameter("id", id)
            .getResultList();
        if (found.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(found.get(0));
    }

    public Optional<Rider> findByAuthUserId(String authUserId) {
        if (authUserId == null || authUserId.isBlank()) {
            return Optional.empty();
        }
        List<Rider> found = em.createQuery(
                "SELECT r FROM Rider r LEFT JOIN FETCH r.pool WHERE r.authUserId = :uid",
                Rider.class
            )
            .setParameter("uid", authUserId)
            .setMaxResults(1)
            .getResultList();
        return found.isEmpty() ? Optional.empty() : Optional.of(found.get(0));
    }

    public List<Rider> findByEmailIgnoreCaseUnlinked(String email) {
        if (email == null || email.isBlank()) {
            return List.of();
        }
        return em.createQuery(
                "SELECT r FROM Rider r WHERE LOWER(r.email) = LOWER(:em) AND r.authUserId IS NULL",
                Rider.class
            )
            .setParameter("em", email.trim())
            .getResultList();
    }

    public List<Rider> findByEmailIgnoreCase(String email) {
        if (email == null || email.isBlank()) {
            return List.of();
        }
        return em.createQuery(
                "SELECT r FROM Rider r LEFT JOIN FETCH r.pool WHERE LOWER(r.email) = LOWER(:em)",
                Rider.class
            )
            .setParameter("em", email.trim())
            .getResultList();
    }

    public void create(Rider rider){
        em.persist(rider);
    }

    public void modify(Rider rider, String firstName, String surname, String email, String phone, String identification, ar.edu.itba.backend.model.VehicleType type, String licensePlate, Boolean available, Boolean active, Double latitude, Double longitude, Pool pool, BigDecimal currentCashAmount, BigDecimal cashLimit, Boolean cashSettlementBlocked) {
        rider.setFirstName(firstName);
        rider.setSurname(surname);
        rider.setEmail(email);
        rider.setPhone(phone);
        rider.setIdentification(identification);
        rider.setType(type);
        rider.setLicensePlate(licensePlate);
        rider.setAvailable(available);
        rider.setActive(active);
        rider.setLatitude(latitude);
        rider.setLongitude(longitude);
        rider.setPool(pool);
        if (currentCashAmount != null) {
            rider.setCurrentCashAmount(currentCashAmount);
        }
        if (cashLimit != null) {
            rider.setCashLimit(cashLimit);
        }
        if (cashSettlementBlocked != null) {
            rider.setCashSettlementBlocked(cashSettlementBlocked);
        }
    }

    public List<Rider> getAll(int offset, int limit){
        Query nativeQuery = em.createNativeQuery("""
            SELECT r.id FROM riders r
        """);

        TypedQuery<Rider> query = em.createQuery(
            "SELECT DISTINCT r FROM Rider r LEFT JOIN FETCH r.pool WHERE r.id IN :idList ORDER BY r.id ASC",
            Rider.class
        );

        return DaoUtils.paginatedQuery(em, nativeQuery, query, offset, limit);
    }

    public List<Rider> getAvailableRiders(int offset, int limit){
        Query nativeQuery = em.createNativeQuery("""
            SELECT r.id FROM riders r WHERE r.available = true AND r.active = true
        """);

        TypedQuery<Rider> query = em.createQuery(
            "SELECT DISTINCT r FROM Rider r LEFT JOIN FETCH r.pool WHERE r.id IN :idList AND r.available = true AND r.active = true ORDER BY r.id ASC",
            Rider.class
        );

        return DaoUtils.paginatedQuery(em, nativeQuery, query, offset, limit);
    }

    public long countByPoolId(long poolId) {
        Long n = em.createQuery("SELECT COUNT(r) FROM Rider r WHERE r.pool.id = :pid", Long.class)
            .setParameter("pid", poolId)
            .getSingleResult();
        return n != null ? n : 0;
    }

    public List<Rider> findByPoolIdOrdered(long poolId) {
        return em.createQuery(
                "SELECT r FROM Rider r WHERE r.pool.id = :pid ORDER BY LOWER(r.surname) ASC, LOWER(r.firstName) ASC",
                Rider.class
            )
            .setParameter("pid", poolId)
            .getResultList();
    }

    public List<Rider> findAvailableActiveByPoolId(long poolId) {
        return em.createQuery(
                """
                    SELECT DISTINCT r FROM Rider r LEFT JOIN FETCH r.pool
                    WHERE r.pool.id = :pid AND r.available = true AND r.active = true
                    """,
                Rider.class
            )
            .setParameter("pid", poolId)
            .getResultList();
    }

    public int syncCashLimitForPool(long poolId, BigDecimal cashLimit) {
        return em.createQuery(
                "UPDATE Rider r SET r.cashLimit = :limit WHERE r.pool.id = :pid"
            )
            .setParameter("limit", cashLimit)
            .setParameter("pid", poolId)
            .executeUpdate();
    }

    public List<Rider> findOverdueCashLimitRiders(LocalDateTime exceededBefore) {
        return em.createQuery(
                """
                SELECT r FROM Rider r
                WHERE r.pool IS NOT NULL
                  AND r.cashSettlementBlocked = false
                  AND r.cashLimitExceededAt IS NOT NULL
                  AND r.cashLimitExceededAt <= :before
                  AND r.currentCashAmount >= r.cashLimit
                """,
                Rider.class
            )
            .setParameter("before", exceededBefore)
            .getResultList();
    }

    public List<Rider> findSettlementGraceExpired(LocalDateTime now) {
        return em.createQuery(
                """
                SELECT r FROM Rider r
                WHERE r.pool IS NOT NULL
                  AND r.cashSettlementBlocked = false
                  AND r.settlementDueDeadlineAt IS NOT NULL
                  AND r.settlementDueDeadlineAt < :now
                  AND r.currentCashAmount >= r.cashLimit
                """,
                Rider.class
            )
            .setParameter("now", now)
            .getResultList();
    }

}