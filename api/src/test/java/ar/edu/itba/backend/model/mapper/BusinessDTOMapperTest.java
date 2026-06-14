package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class BusinessDTOMapperTest {

    @Test
    void map_includesPoolGeoAndPayoutFields() {
        Pool pool = new Pool();
        pool.setId(3L);
        pool.setCenterLatitude(-34.6037);
        pool.setCenterLongitude(-58.3816);
        pool.setOperationRadiusMeters(8000);

        Business business = new Business("Panadería", "pan@test.local", "111", "Av Central 100");
        business.setId(8L);
        business.setActive(true);
        business.setPool(pool);
        business.setLatitude(-34.60);
        business.setLongitude(-58.38);
        business.setPayoutCbu("0000000000000000000002");
        business.setPayoutAlias("pan.alias");

        var dto = BusinessDTOMapper.map(business);

        assertEquals(8L, dto.id());
        assertEquals("Panadería", dto.name());
        assertEquals(3L, dto.poolId());
        assertEquals(-34.6037, dto.poolCenterLatitude());
        assertEquals(8000, dto.poolOperationRadiusMeters());
        assertEquals("0000000000000000000002", dto.payoutCbu());
        assertEquals("pan.alias", dto.payoutAlias());
        assertTrue(dto.active());
    }

    @Test
    void map_withoutPoolLeavesGeoFieldsNull() {
        Business business = new Business("Libre", "libre@test.local", "222", "Calle 2");
        business.setId(2L);

        var dto = BusinessDTOMapper.map(business);
        assertEquals(null, dto.poolId());
        assertEquals(null, dto.poolCenterLatitude());
        assertEquals(null, dto.poolOperationRadiusMeters());
    }
}
