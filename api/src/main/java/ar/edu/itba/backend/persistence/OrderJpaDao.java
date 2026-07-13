package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Repository;

import ar.edu.itba.backend.time.EstimatedReadyTimeUtc;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Objects;
import java.util.Map;
import java.util.Optional;


@Repository
public class OrderJpaDao {

    private static final String READY_GEOCODED_PREDICATE = """
          AND (o.geocodeFailed IS NULL OR o.geocodeFailed = false)
          AND o.destinationLatitude IS NOT NULL
          AND o.destinationLongitude IS NOT NULL
        """;

    @PersistenceContext
    private EntityManager em;

    private void prepareSearchParams(
        StringBuilder query,
        Map<String, Object> params,
        OrderStatus status,
        List<OrderStatus> statuses,
        Long businessId,
        Long riderId,
        Collection<Long> restrictBusinessIds,
        String searchQuery
    ) {
        query.append(" WHERE 1=1 ");
        if (restrictBusinessIds != null && !restrictBusinessIds.isEmpty()) {
            query.append(" AND o.business_id IN :businessIds ");
            params.put("businessIds", restrictBusinessIds);
        } else {
            DaoUtils.addQueryCondition(query, " AND o.business_id = :businessId ", params, "businessId", businessId);
        }
        DaoUtils.addQueryCondition(query, " AND o.rider_id = :riderId ", params, "riderId", riderId);
        if (statuses != null && !statuses.isEmpty()) {
            query.append(" AND o.status IN :orderStatuses ");
            params.put(
                "orderStatuses",
                statuses.stream().map(OrderStatus::name).toList()
            );
        } else if (status != null) {
            DaoUtils.addQueryCondition(query, " AND o.status = :orderStatus ", params, "orderStatus", status.toString());
        }
        if (searchQuery != null && !searchQuery.isBlank()) {
            query.append("""
                 AND (
                  CAST(o.id AS VARCHAR) LIKE :searchQ
                  OR LOWER(COALESCE(o.destination_address, '')) LIKE :searchQ
                  OR LOWER(COALESCE(o.client_phone, '')) LIKE :searchQ
                  OR LOWER(COALESCE(o.notes, '')) LIKE :searchQ
                  OR LOWER(COALESCE(o.description, '')) LIKE :searchQ
                  OR LOWER(TRIM(CONCAT(COALESCE(r.first_name, ''), ' ', COALESCE(r.surname, '')))) LIKE :searchQ
                )
                """);
            params.put("searchQ", DaoUtils.prepareSearchString(searchQuery.trim().toLowerCase()));
        }
    }

    private static String resolveOrderByClause(String sortBy, String sortDir) {
        String dir = "asc".equalsIgnoreCase(sortDir) ? "ASC" : "DESC";
        String normalized = sortBy == null ? "" : sortBy.trim().toLowerCase();
        String column = "amount".equals(normalized) ? "o.amount" : "o.creation_date";
        return " ORDER BY " + column + " " + dir + ", o.id " + dir + " ";
    }

    private static boolean needsRiderJoin(String searchQuery) {
        return searchQuery != null && !searchQuery.isBlank();
    }

    public long countOrders(
        OrderStatus status,
        List<OrderStatus> statuses,
        Long businessId,
        Long riderId,
        Collection<Long> restrictBusinessIds
    ) {
        return countOrders(status, statuses, businessId, riderId, restrictBusinessIds, null);
    }

    public long countOrders(
        OrderStatus status,
        List<OrderStatus> statuses,
        Long businessId,
        Long riderId,
        Collection<Long> restrictBusinessIds,
        String searchQuery
    ) {
        StringBuilder nativeQueryStr = new StringBuilder();
        Map<String, Object> params = new HashMap<>();

        nativeQueryStr.append("SELECT COUNT(o.id) FROM orders o ");
        if (needsRiderJoin(searchQuery)) {
            nativeQueryStr.append("LEFT JOIN riders r ON r.id = o.rider_id ");
        }
        prepareSearchParams(
            nativeQueryStr, params, status, statuses, businessId, riderId, restrictBusinessIds, searchQuery
        );

        Query nativeQuery = em.createNativeQuery(nativeQueryStr.toString());
        for (Map.Entry<String, Object> entry : params.entrySet()) {
            nativeQuery.setParameter(entry.getKey(), entry.getValue());
        }
        Number count = (Number) nativeQuery.getSingleResult();
        return count != null ? count.longValue() : 0L;
    }

    public List<Order> findAll(
        OrderStatus status,
        List<OrderStatus> statuses,
        Long businessId,
        Long riderId,
        Collection<Long> restrictBusinessIds,
        int offset,
        int limit
    ) {
        return findAll(status, statuses, businessId, riderId, restrictBusinessIds, offset, limit, null, null, null);
    }

    public List<Order> findAll(
        OrderStatus status,
        List<OrderStatus> statuses,
        Long businessId,
        Long riderId,
        Collection<Long> restrictBusinessIds,
        int offset,
        int limit,
        String searchQuery,
        String sortBy,
        String sortDir
    ) {
        StringBuilder nativeQueryStr = new StringBuilder();
        Map<String, Object> params = new HashMap<>();

        nativeQueryStr.append("SELECT o.id FROM orders o ");
        if (needsRiderJoin(searchQuery)) {
            nativeQueryStr.append("LEFT JOIN riders r ON r.id = o.rider_id ");
        }
        prepareSearchParams(
            nativeQueryStr, params, status, statuses, businessId, riderId, restrictBusinessIds, searchQuery
        );
        nativeQueryStr.append(resolveOrderByClause(sortBy, sortDir));

        Query nativeQuery = em.createNativeQuery(nativeQueryStr.toString());
        for (Map.Entry<String, Object> entry : params.entrySet()) {
            nativeQuery.setParameter(entry.getKey(), entry.getValue());
        }

        // No ORDER BY here: DaoUtils.paginatedQuery reorders to match the native id page.
        TypedQuery<Order> query = em.createQuery("""
            SELECT DISTINCT o FROM Order o
            LEFT JOIN FETCH o.business b
            LEFT JOIN FETCH b.pool
            LEFT JOIN FETCH o.rider r
            LEFT JOIN FETCH r.pool
            WHERE o.id IN :idList
            """, Order.class);

        return DaoUtils.paginatedQuery(em, nativeQuery, query, offset, limit);
    }

    public Order create(Order order){
        em.persist(order);
        return order;
    }

    public void flush() {
        em.flush();
    }

    public List<Order> findByStatus(OrderStatus status) {
        return findAll(status, null, null, null, null, 0, 100);
    }

    public Optional<Order> findById(long id) {
        List<Order> found = em.createQuery("""
            SELECT DISTINCT o FROM Order o
            LEFT JOIN FETCH o.business b
            LEFT JOIN FETCH b.pool
            LEFT JOIN FETCH o.rider r
            LEFT JOIN FETCH r.pool
            WHERE o.id = :id
            """, Order.class)
            .setParameter("id", id)
            .getResultList();
        if (found.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(found.get(0));
    }

    /**
     * Pedidos visibles para un repartidor autenticado: solo los asignados a él.
     */
    public List<Order> findForRiderScope(OrderStatus status, long riderId, Long poolId, int offset, int limit) {
        StringBuilder jpql = new StringBuilder("""
            SELECT DISTINCT o FROM Order o
            LEFT JOIN FETCH o.business b
            LEFT JOIN FETCH b.pool
            LEFT JOIN FETCH o.rider r
            LEFT JOIN FETCH r.pool
            WHERE o.rider.id = :riderId
            """);
        if (status != null) {
            jpql.append(" AND o.status = :orderStatus");
        }
        jpql.append(" ORDER BY o.id DESC");

        TypedQuery<Order> query = em.createQuery(jpql.toString(), Order.class);
        query.setParameter("riderId", riderId);
        if (status != null) {
            query.setParameter("orderStatus", status);
        }
        query.setFirstResult(offset);
        query.setMaxResults(limit);
        return query.getResultList();
    }

    public List<Order> findReadyByPoolId(long poolId, int limit) {
        return em.createQuery("""
                SELECT DISTINCT o FROM Order o
                JOIN FETCH o.business b
                LEFT JOIN FETCH b.pool
                LEFT JOIN FETCH o.rider r
                LEFT JOIN FETCH r.pool
                WHERE o.status = :st AND b.pool.id = :pid
                """ + READY_GEOCODED_PREDICATE + """
                ORDER BY o.creationDate ASC
                """, Order.class)
            .setParameter("st", OrderStatus.READY)
            .setParameter("pid", poolId)
            .setMaxResults(limit)
            .getResultList();
    }

    public long countReadyByPoolId(long poolId) {
        return em.createQuery("""
                SELECT COUNT(DISTINCT o.id) FROM Order o
                JOIN o.business b
                WHERE o.status = :st AND b.pool.id = :pid
                """ + READY_GEOCODED_PREDICATE,
                Long.class)
            .setParameter("st", OrderStatus.READY)
            .setParameter("pid", poolId)
            .getSingleResult();
    }

    /** PENDING con hora estimada vencida (o sin estimación) para promover a READY. */
    public List<Order> findPendingDueForReadyPromotion(int limit) {
        LocalDateTime nowUtc = EstimatedReadyTimeUtc.nowStored();
        return em.createQuery("""
                SELECT DISTINCT o FROM Order o
                JOIN FETCH o.business b
                LEFT JOIN FETCH b.pool
                WHERE o.status = :st
                  AND o.estimatedReadyTime IS NOT NULL
                  AND o.estimatedReadyTime <= :nowUtc
                """ + READY_GEOCODED_PREDICATE + """
                ORDER BY o.creationDate ASC
                """, Order.class)
            .setParameter("st", OrderStatus.PENDING)
            .setParameter("nowUtc", nowUtc)
            .setMaxResults(limit)
            .getResultList();
    }

    public List<Order> findPendingGeocodeRetryCandidates(int limit) {
        return em.createQuery("""
                SELECT DISTINCT o FROM Order o
                JOIN FETCH o.business b
                LEFT JOIN FETCH b.pool
                WHERE o.status = :st
                  AND o.destinationAddress IS NOT NULL
                  AND TRIM(o.destinationAddress) <> ''
                  AND (
                    o.geocodeFailed = true
                    OR o.destinationLatitude IS NULL
                    OR o.destinationLongitude IS NULL
                  )
                ORDER BY o.creationDate ASC
                """, Order.class)
            .setParameter("st", OrderStatus.PENDING)
            .setMaxResults(limit)
            .getResultList();
    }

    public List<Order> findActiveByPoolId(long poolId, int limit) {
        return em.createQuery("""
                SELECT DISTINCT o FROM Order o
                JOIN FETCH o.business b
                LEFT JOIN FETCH b.pool
                LEFT JOIN FETCH o.rider r
                WHERE b.pool.id = :pid AND o.status IN :sts
                ORDER BY o.creationDate ASC, o.id ASC
                """, Order.class)
            .setParameter("pid", poolId)
            .setParameter("sts", List.of(
                OrderStatus.PENDING,
                OrderStatus.READY,
                OrderStatus.ASSIGNED,
                OrderStatus.IN_TRAVEL,
                OrderStatus.RETURNING,
                OrderStatus.AWAITING_ADDRESS_FIX,
                OrderStatus.AWAITING_MERCHANT_REMEDIATION,
                OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM
            ))
            .setMaxResults(limit)
            .getResultList();
    }

    public List<Long> findDistinctPoolIdsWithReadyOrders() {
        return em.createQuery(
                "SELECT DISTINCT b.pool.id FROM Order o JOIN o.business b WHERE o.status = :st AND b.pool IS NOT NULL",
                Long.class
            )
            .setParameter("st", OrderStatus.READY)
            .getResultList()
            .stream()
            .filter(Objects::nonNull)
            .toList();
    }

    public long countActiveOrdersForRider(long riderId) {
        Long n = em.createQuery(
                "SELECT COUNT(o) FROM Order o WHERE o.rider.id = :rid AND o.status IN :sts",
                Long.class
            )
            .setParameter("rid", riderId)
            .setParameter(
                "sts",
                List.of(
                    OrderStatus.ASSIGNED,
                    OrderStatus.IN_TRAVEL,
                    OrderStatus.RETURNING,
                    OrderStatus.AWAITING_ADDRESS_FIX,
                    OrderStatus.AWAITING_MERCHANT_REMEDIATION,
                    OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM
                )
            )
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public List<Order> findActiveOrdersForRider(long riderId) {
        return em.createQuery("""
                SELECT DISTINCT o FROM Order o
                LEFT JOIN FETCH o.business b
                LEFT JOIN FETCH b.pool
                WHERE o.rider.id = :rid AND o.status IN :sts
                ORDER BY o.assignedDate ASC NULLS LAST, o.id ASC
                """, Order.class)
            .setParameter("rid", riderId)
            .setParameter("sts", List.of(OrderStatus.ASSIGNED, OrderStatus.IN_TRAVEL))
            .getResultList();
    }

    public LocalDateTime findLastDeliveredAtForRider(long riderId) {
        List<LocalDateTime> rows = em.createQuery(
                "SELECT MAX(o.deliveredDate) FROM Order o WHERE o.rider.id = :rid AND o.status = :st",
                LocalDateTime.class
            )
            .setParameter("rid", riderId)
            .setParameter("st", OrderStatus.DELIVERED)
            .getResultList();
        if (rows.isEmpty()) {
            return null;
        }
        return rows.get(0);
    }

    public int countAssignmentsToRiderSince(long riderId, LocalDateTime since) {
        if (since == null) {
            return 0;
        }
        Long n = em.createQuery(
                "SELECT COUNT(o) FROM Order o WHERE o.rider.id = :rid AND o.assignedDate IS NOT NULL AND o.assignedDate > :since",
                Long.class
            )
            .setParameter("rid", riderId)
            .setParameter("since", since)
            .getSingleResult();
        return n != null ? n.intValue() : 0;
    }

    /**
     * Pedidos ASSIGNED cuya fecha de asignación es anterior al umbral (spec 007).
     */
    public List<Order> findStaleAssigned(LocalDateTime assignedBefore) {
        return em.createQuery("""
                SELECT DISTINCT o FROM Order o
                JOIN FETCH o.business b
                LEFT JOIN FETCH b.pool
                LEFT JOIN FETCH o.rider
                WHERE o.status = :st
                  AND o.assignedDate IS NOT NULL
                  AND o.assignedDate < :before
                ORDER BY o.assignedDate ASC
                """, Order.class)
            .setParameter("st", OrderStatus.ASSIGNED)
            .setParameter("before", assignedBefore)
            .getResultList();
    }

    public List<Order> findAssignedCashOrdersWithoutPickupForRider(long riderId) {
        return em.createQuery("""
                SELECT DISTINCT o FROM Order o
                JOIN FETCH o.business b
                LEFT JOIN FETCH b.pool
                LEFT JOIN FETCH o.rider
                WHERE o.rider.id = :rid
                  AND o.status = :st
                  AND o.pickedUpDate IS NULL
                  AND UPPER(TRIM(o.paymentMethod)) = 'CASH'
                ORDER BY o.assignedDate ASC NULLS LAST, o.id ASC
                """, Order.class)
            .setParameter("rid", riderId)
            .setParameter("st", OrderStatus.ASSIGNED)
            .getResultList();
    }

    public List<Object[]> countDeliveredByBusinessInPoolBetween(
        long poolId,
        LocalDateTime start,
        LocalDateTime end
    ) {
        return em.createQuery(
                """
                SELECT b.id, COUNT(o) FROM Order o JOIN o.business b
                WHERE o.status = :st AND b.pool.id = :pid
                  AND o.deliveredDate IS NOT NULL
                  AND o.deliveredDate >= :start AND o.deliveredDate <= :end
                GROUP BY b.id
                """,
                Object[].class
            )
            .setParameter("st", OrderStatus.DELIVERED)
            .setParameter("pid", poolId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getResultList();
    }

    public long countDeliveredInPoolBetween(long poolId, LocalDateTime start, LocalDateTime end) {
        Long n = em.createQuery(
                "SELECT COUNT(o) FROM Order o JOIN o.business b WHERE o.status = :st "
                    + "AND b.pool.id = :pid AND o.deliveredDate IS NOT NULL "
                    + "AND o.deliveredDate >= :start AND o.deliveredDate <= :end",
                Long.class
            )
            .setParameter("st", OrderStatus.DELIVERED)
            .setParameter("pid", poolId)
            .setParameter("start", start)
            .setParameter("end", end)
            .getSingleResult();
        return n != null ? n : 0L;
    }

    public List<Order> findAwaitingAddressFixExpired(LocalDateTime now, int limit) {
        return em.createQuery(
                """
                SELECT o FROM Order o
                WHERE o.status = :st
                  AND o.addressCorrectionDeadlineAt IS NOT NULL
                  AND o.addressCorrectionDeadlineAt < :now
                ORDER BY o.addressCorrectionDeadlineAt ASC, o.id ASC
                """,
                Order.class
            )
            .setParameter("st", OrderStatus.AWAITING_ADDRESS_FIX)
            .setParameter("now", now)
            .setMaxResults(limit)
            .getResultList();
    }

    public List<Order> findAwaitingMerchantRemediationExpired(LocalDateTime now, int limit) {
        return em.createQuery(
                """
                SELECT o FROM Order o
                WHERE o.status = :st
                  AND o.merchantRemediationDeadlineAt IS NOT NULL
                  AND o.merchantRemediationDeadlineAt < :now
                ORDER BY o.merchantRemediationDeadlineAt ASC, o.id ASC
                """,
                Order.class
            )
            .setParameter("st", OrderStatus.AWAITING_MERCHANT_REMEDIATION)
            .setParameter("now", now)
            .setMaxResults(limit)
            .getResultList();
    }

    public List<Order> findAwaitingMerchantClosedConfirmExpired(LocalDateTime now, int limit) {
        return em.createQuery(
                """
                SELECT o FROM Order o
                WHERE o.status = :st
                  AND o.merchantClosedConfirmDeadlineAt IS NOT NULL
                  AND o.merchantClosedConfirmDeadlineAt < :now
                ORDER BY o.merchantClosedConfirmDeadlineAt ASC, o.id ASC
                """,
                Order.class
            )
            .setParameter("st", OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM)
            .setParameter("now", now)
            .setMaxResults(limit)
            .getResultList();
    }
}
