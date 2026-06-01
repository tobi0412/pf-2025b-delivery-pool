package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.PoolShiftSlot;
import org.junit.jupiter.api.Test;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ShiftReservationServiceTest {

    @Test
    void overnightWeeklySlotOverlapsNextDayExtra() {
        PoolShiftSlot weekly = slot(DayOfWeek.TUESDAY, null, LocalTime.of(20, 0), LocalTime.of(2, 0));
        PoolShiftSlot overlappingExtra = slot(null, LocalDate.of(2026, 6, 3), LocalTime.of(0, 30), LocalTime.of(1, 0));
        PoolShiftSlot laterExtra = slot(null, LocalDate.of(2026, 6, 3), LocalTime.of(3, 0), LocalTime.of(4, 0));

        assertTrue(ShiftReservationService.overlaps(weekly, overlappingExtra));
        assertFalse(ShiftReservationService.overlaps(weekly, laterExtra));
    }

    private static PoolShiftSlot slot(
        DayOfWeek dayOfWeek,
        LocalDate localDate,
        LocalTime start,
        LocalTime end
    ) {
        PoolShiftSlot slot = new PoolShiftSlot();
        slot.setDayOfWeek(dayOfWeek);
        slot.setLocalDate(localDate);
        slot.setStartTime(start);
        slot.setEndTime(end);
        return slot;
    }
}
