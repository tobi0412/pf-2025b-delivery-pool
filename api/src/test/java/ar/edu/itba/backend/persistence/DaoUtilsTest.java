package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class DaoUtilsTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private EntityManager em;

    @Autowired
    private RiderJpaDao riderDao;

    @Test
    void prepareSearchString_escapesWildcardsAndHandlesNull() {
        assertEquals("%", DaoUtils.prepareSearchString(null));
        assertEquals("%foo%", DaoUtils.prepareSearchString("foo"));
        assertEquals("%a\\%b\\_c%", DaoUtils.prepareSearchString("a%b_c"));
    }

    @Test
    void addQueryCondition_appendsOnlyWhenParamPresent() {
        StringBuilder query = new StringBuilder("SELECT o FROM Order o WHERE 1=1 ");
        Map<String, Object> params = new HashMap<>();

        DaoUtils.addQueryCondition(query, " AND o.status = :status ", params, "status", "READY");
        assertTrue(query.toString().contains(":status"));
        assertEquals("READY", params.get("status"));

        DaoUtils.addQueryCondition(query, " AND o.rider_id = :riderId ", params, "riderId", null);
        assertFalse(query.toString().contains(":riderId"));
    }

    @Test
    void getRowCount_countsPersistedRiders() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        long count = DaoUtils.getRowCount(em, "Rider r", "r", "", Map.of());
        assertTrue(count >= 1);
        assertEquals(
            riderDao.countByPoolId(scenario.poolId()),
            DaoUtils.getRowCount(em, "Rider r", "r", "WHERE r.pool.id = :pid", Map.of("pid", scenario.poolId()))
        );
    }

    @Test
    void orderByIdList_preservesNativePageOrder() {
        record Row(long id, String label) {}
        List<Long> idOrder = List.of(3L, 1L, 2L);
        List<Row> hydrated = List.of(new Row(1, "a"), new Row(2, "b"), new Row(3, "c"));
        List<Row> ordered = DaoUtils.orderByIdList(idOrder, hydrated, Row::id);
        assertEquals(List.of(3L, 1L, 2L), ordered.stream().map(Row::id).toList());
    }
}
