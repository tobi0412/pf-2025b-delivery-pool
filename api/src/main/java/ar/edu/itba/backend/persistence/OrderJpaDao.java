package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Repository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;


@Repository
public class OrderJpaDao {

    @PersistenceContext
    private EntityManager em;

    private void prepareSearchParams(StringBuilder query, Map<String, Object> params, OrderStatus status, Long businessId, Long riderId){
        query.append(" WHERE 1=1 ");
        DaoUtils.addQueryCondition(query, " AND o.business_id = :businessId ", params, "businessId", businessId);
        DaoUtils.addQueryCondition(query, " AND o.rider_id = :riderId ", params, "riderId", riderId);
        if (status != null) {
            DaoUtils.addQueryCondition(query, " AND o.status = :orderStatus ", params, "orderStatus", status.toString());
        }
    }

    public List<Order> findAll(OrderStatus status, Long businessId, Long riderId, int offset, int limit){
        StringBuilder nativeQueryStr = new StringBuilder();
        Map<String, Object> params = new HashMap<>();

        nativeQueryStr.append("SELECT o.id FROM orders o ");
        prepareSearchParams(nativeQueryStr, params, status, businessId, riderId);

        Query nativeQuery = em.createNativeQuery(nativeQueryStr.toString());
        for(Map.Entry<String, Object> entry : params.entrySet()) {
            nativeQuery.setParameter(entry.getKey(), entry.getValue());
        }

        TypedQuery<Order> query = em.createQuery("SELECT o FROM Order o WHERE o.id IN :idList ORDER BY o.id DESC", Order.class);

        return DaoUtils.paginatedQuery(em, nativeQuery, query, offset, limit);
    }

    public Order create(Order order){
        em.persist(order);
        return order;
    }

    public List<Order> findByStatus(OrderStatus status){
        return findAll(status, null, null, 0, 100); //TODO
    }

    public Optional<Order> findById(long id){
        return Optional.ofNullable(em.find(Order.class, id));
    }
}
