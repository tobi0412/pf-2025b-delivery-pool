package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.model.ShiftReservation;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class RiderAssignmentEligibilityServiceTest {

    @Test
    void activeSlotUsesPoolLocalDateNotServerUtcDate() {
        ShiftReservation reservation = mock(ShiftReservation.class);
        PoolShiftSlot slot = mock(PoolShiftSlot.class);
        when(reservation.getCheckedInAt()).thenReturn(LocalDateTime.of(2026, 5, 31, 21, 0));
        when(reservation.getCheckedOutAt()).thenReturn(null);
        when(reservation.getServiceDate()).thenReturn(LocalDate.of(2026, 5, 31));
        when(reservation.getSlot()).thenReturn(slot);
        when(slot.getStartTime()).thenReturn(LocalTime.of(18, 0));
        when(slot.getEndTime()).thenReturn(LocalTime.of(23, 59));

        LocalDateTime poolNow = LocalDateTime.of(2026, 5, 31, 22, 0);
        LocalDateTime serverUtcNow = LocalDateTime.of(2026, 6, 1, 1, 0);

        assertTrue(RiderAssignmentEligibilityService.isReservationInActiveSlot(reservation, poolNow));
        assertFalse(RiderAssignmentEligibilityService.isReservationInActiveSlot(reservation, serverUtcNow));
    }
}
