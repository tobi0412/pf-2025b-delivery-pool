package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.VehicleType;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

class RiderDTOMapperTest {

    @Test
    void map_includesPoolCashAndPayoutFields() {
        Pool pool = new Pool();
        pool.setId(7L);
        pool.setCashLimitDefault(new BigDecimal("15000"));

        Rider rider = new Rider();
        rider.setId(5L);
        rider.setFirstName("Bruno");
        rider.setSurname("Moto");
        rider.setEmail("bruno@test.local");
        rider.setPhone("444");
        rider.setIdentification("ID-1");
        rider.setType(VehicleType.MOTORCYCLE);
        rider.setLicensePlate("ABC123");
        rider.setActive(true);
        rider.setLatitude(-34.6);
        rider.setLongitude(-58.38);
        rider.setLocationUpdatedAt(LocalDateTime.of(2026, 5, 10, 9, 0));
        rider.setPool(pool);
        rider.setCurrentCashAmount(new BigDecimal("2500"));
        rider.setCashLimit(new BigDecimal("12000"));
        rider.setCashSettlementBlocked(true);
        rider.setPayoutCbu("0000000000000000000001");
        rider.setPayoutAlias("bruno.alias");
        rider.setPoolJoinBlocked(false);

        var dto = RiderDTOMapper.map(rider);

        assertEquals(5L, dto.id());
        assertEquals("Bruno", dto.firstName());
        assertEquals(7L, dto.poolId());
        assertEquals(0, new BigDecimal("2500").compareTo(dto.currentCashAmount()));
        assertEquals(0, new BigDecimal("12000").compareTo(dto.cashLimit()));
        assertEquals("0000000000000000000001", dto.payoutCbu());
        assertEquals("bruno.alias", dto.payoutAlias());
        assertFalse(dto.poolJoinBlocked());
    }

    @Test
    void map_defaultsNullCashAmountToZero() {
        Rider rider = new Rider();
        rider.setId(1L);
        rider.setFirstName("Solo");
        rider.setSurname("Rider");
        rider.setEmail("solo@test.local");
        rider.setType(VehicleType.BIKE);
        rider.setActive(true);

        var dto = RiderDTOMapper.map(rider);
        assertEquals(0, BigDecimal.ZERO.compareTo(dto.currentCashAmount()));
    }
}
