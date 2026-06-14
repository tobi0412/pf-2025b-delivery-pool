package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.model.Pool;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PoolDTOMapperTest {

    @Test
    void map_includesOperationalFields() {
        Pool pool = new Pool();
        pool.setId(12L);
        pool.setName("Cooperativa Norte");
        pool.setAdminAuthUserId("admin-sub");
        pool.setCashLimitDefault(new BigDecimal("10000"));
        pool.setOperationRadiusMeters(12000);
        pool.setCenterLatitude(-34.60);
        pool.setCenterLongitude(-58.38);
        pool.setActive(true);
        pool.setHourlyRate(new BigDecimal("8000"));
        pool.setCostEqualShareRatio(new BigDecimal("0.5"));
        pool.setSettlementGraceHours(24);
        pool.setOpenForRequests(true);
        pool.setMaxRiders(20);
        pool.setMaxBusinesses(15);

        var dto = PoolDTOMapper.map(pool);

        assertEquals(12L, dto.id());
        assertEquals("Cooperativa Norte", dto.name());
        assertEquals("admin-sub", dto.adminAuthUserId());
        assertEquals(0, new BigDecimal("10000").compareTo(dto.cashLimitDefault()));
        assertEquals(12000, dto.operationRadiusMeters());
        assertTrue(dto.active());
        assertEquals(20, dto.maxRiders());
        assertEquals(15, dto.maxBusinesses());
    }

    @Test
    void map_preservesNullOptionalFields() {
        Pool pool = new Pool();
        pool.setId(1L);
        pool.setName("Mínimo");
        pool.setActive(false);

        var dto = PoolDTOMapper.map(pool);
        assertEquals(null, dto.hourlyRate());
        assertEquals(null, dto.openForRequests());
    }
}
