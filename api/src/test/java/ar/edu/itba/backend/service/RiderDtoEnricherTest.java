package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderDTO;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.VehicleType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class RiderDtoEnricherTest {

    @Mock
    SettlementSuggestionService settlementSuggestionService;
    @Mock
    SettlementGraceService settlementGraceService;
    @Mock
    RiderAssignmentEligibilityService riderEligibilityService;

    @InjectMocks
    RiderDtoEnricher enricher;

    @Test
    void enrichForList_setsOnShiftWithoutPerRiderLookups() {
        Rider rider = rider(1L, new BigDecimal("5000"));

        RiderDTO dto = enricher.enrichForList(rider, true);

        assertEquals(1L, dto.id());
        assertTrue(dto.onShift());
        verifyNoInteractions(riderEligibilityService);
        verifyNoInteractions(settlementSuggestionService);
        verifyNoInteractions(settlementGraceService);
    }

    @Test
    void enrichOnShiftList_marksAllOnShiftWithoutLookups() {
        List<RiderDTO> dtos = enricher.enrichOnShiftList(List.of(
            rider(1L, BigDecimal.ZERO),
            rider(2L, new BigDecimal("9999"))
        ));

        assertEquals(2, dtos.size());
        assertTrue(dtos.get(0).onShift());
        assertTrue(dtos.get(1).onShift());
        verifyNoInteractions(riderEligibilityService);
        verifyNoInteractions(settlementSuggestionService);
        verifyNoInteractions(settlementGraceService);
    }

    @Test
    void enrichList_resolvesOnShiftOnceForWholeList() {
        Rider a = rider(10L, BigDecimal.ZERO);
        Rider b = rider(20L, BigDecimal.ZERO);
        org.mockito.Mockito.when(riderEligibilityService.findAllOnShift(any()))
            .thenReturn(List.of(a));

        List<RiderDTO> dtos = enricher.enrichList(List.of(a, b));

        assertTrue(dtos.get(0).onShift());
        assertEquals(false, dtos.get(1).onShift());
        verify(riderEligibilityService).findAllOnShift(any());
        verify(riderEligibilityService, never()).isOnShift(any(Rider.class), any());
        verify(riderEligibilityService, never()).isOnShift(anyLong(), any());
        verifyNoInteractions(settlementSuggestionService);
    }

    private static Rider rider(long id, BigDecimal cash) {
        Rider rider = new Rider();
        rider.setId(id);
        rider.setFirstName("R");
        rider.setSurname("" + id);
        rider.setEmail("r" + id + "@test.local");
        rider.setPhone("1");
        rider.setIdentification("ID-" + id);
        rider.setType(VehicleType.BIKE);
        rider.setLicensePlate("P" + id);
        rider.setActive(true);
        rider.setCurrentCashAmount(cash);
        rider.setCashLimit(new BigDecimal("1000"));
        Pool pool = new Pool();
        pool.setId(1L);
        rider.setPool(pool);
        return rider;
    }
}
