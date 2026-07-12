package ar.edu.itba.backend.persistence;


import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceUnitUtil;
import jakarta.persistence.Query;
import jakarta.persistence.TypedQuery;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

public class DaoUtils {

    private DaoUtils(){}

    static String prepareSearchString(String search){
        if (search == null) return "%";
        return "%" + search.replaceAll("[%_]", "\\\\$0") + "%";
    }

    static void addQueryCondition(StringBuilder query, String condition, Map<String, Object> params, String paramName, Object param){
        if (param != null){
            query.append(condition);
            params.put(paramName, param);
        }
    }

    static long getRowCount(EntityManager em, String tableName, String countedRow, String conditions, Map<String, Object> params){

        Query query = em.createQuery(
            "SELECT COUNT(DISTINCT " + countedRow + " ) FROM " + tableName + " " + conditions
        );
        for (Map.Entry<String, Object> entry : params.entrySet()) {
            query.setParameter(entry.getKey(), entry.getValue());
        }
        return (Long) query.getSingleResult();
    }

    static long getRowCount(EntityManager em, String tableName, String countedRow){
        return getRowCount(em, tableName, countedRow,"", Map.of());
    }


    static <T> List<T> paginatedQuery(EntityManager em, Query nativeQuery, TypedQuery<T> query, int offset, int limit){

        nativeQuery.setFirstResult(offset);
        nativeQuery.setMaxResults(limit);


        @SuppressWarnings("unchecked")
        List<Number> rawIds = nativeQuery.getResultList();
        List<Long> idList = rawIds.stream()
            .map(Number::longValue)
            .toList();

        if (idList.isEmpty()){
            return Collections.emptyList();
        }

        query.setParameter("idList", idList);
        return orderByIdList(idList, query.getResultList(), idOf(em));
    }

    /**
     * Reorders hydrated entities to match the native id page order.
     * JPQL {@code IN :idList} does not preserve that order.
     */
    static <T> List<T> orderByIdList(List<Long> idList, List<T> items, Function<T, Long> idExtractor) {
        if (idList == null || idList.isEmpty() || items == null || items.isEmpty()) {
            return items == null ? List.of() : items;
        }
        Map<Long, T> byId = new HashMap<>(items.size());
        for (T item : items) {
            Long id = idExtractor.apply(item);
            if (id != null) {
                byId.put(id, item);
            }
        }
        List<T> ordered = new ArrayList<>(idList.size());
        for (Long id : idList) {
            T item = byId.get(id);
            if (item != null) {
                ordered.add(item);
            }
        }
        return ordered;
    }

    private static <T> Function<T, Long> idOf(EntityManager em) {
        PersistenceUnitUtil util = em.getEntityManagerFactory().getPersistenceUnitUtil();
        return item -> {
            Object id = util.getIdentifier(item);
            return id instanceof Number number ? number.longValue() : null;
        };
    }
}
