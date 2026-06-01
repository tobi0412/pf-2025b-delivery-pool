package ar.edu.itba.backend.shifts;

import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.model.ShiftReservation;
import org.junit.jupiter.api.Test;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ShiftReservationTimingTest {

    @Test
    void lateJoinGetsGraceFromBookingTime() {
        LocalDate date = LocalDate.of(2026, 5, 21);
        LocalDateTime slotStart = LocalDateTime.of(date, LocalTime.of(13, 0));
        LocalDateTime bookedAt = slotStart.plusHours(2);

        ShiftReservation reservation = reservation(date, slotStart.toLocalTime(), bookedAt);

        LocalDateTime graceEnd = ShiftReservationTiming.noShowGraceEnd(reservation, 10, 5);
        assertTrue(graceEnd.isAfter(slotStart.plusMinutes(10)));
        assertEqualsTime(bookedAt.plusMinutes(5), graceEnd);

        assertFalse(ShiftReservationTiming.isPastNoShowGrace(
            reservation,
            bookedAt.plusMinutes(3),
            10,
            5
        ));
        assertTrue(ShiftReservationTiming.isPastNoShowGrace(
            reservation,
            bookedAt.plusMinutes(6),
            10,
            5
        ));
    }

    @Test
    void checkInWindowOpensBeforeSlotStart() {
        LocalDate date = LocalDate.of(2026, 5, 21);
        PoolShiftSlot slot = slot(date, LocalTime.of(10, 0), LocalTime.of(14, 0));
        LocalDateTime nineFortyFive = LocalDateTime.of(date, LocalTime.of(9, 45));
        assertTrue(ShiftReservationTiming.isWithinCheckInWindow(slot, date, nineFortyFive, 15));
        assertFalse(ShiftReservationTiming.isSlotInProgress(slot, date, nineFortyFive));
    }

    @Test
    void checkInWindowClosesAtSlotEnd() {
        LocalDate date = LocalDate.of(2026, 5, 21);
        PoolShiftSlot slot = slot(date, LocalTime.of(10, 0), LocalTime.of(14, 0));
        assertFalse(ShiftReservationTiming.isWithinCheckInWindow(
            slot, date, LocalDateTime.of(date, LocalTime.of(14, 0)), 15));
    }

    @Test
    void onTimeBookingUsesGraceFromSlotStart() {
        LocalDate date = LocalDate.of(2026, 5, 21);
        LocalDateTime slotStart = LocalDateTime.of(date, LocalTime.of(9, 0));
        LocalDateTime bookedAt = slotStart.minusHours(1);

        ShiftReservation reservation = reservation(date, slotStart.toLocalTime(), bookedAt);

        LocalDateTime graceEnd = ShiftReservationTiming.noShowGraceEnd(reservation, 10, 5);
        assertEqualsTime(slotStart.plusMinutes(10), graceEnd);
    }

    @Test
    void overnightSlotBelongsToItsStartingBusinessDay() {
        LocalDate tuesday = LocalDate.of(2026, 5, 19);
        PoolShiftSlot slot = slot(tuesday, LocalTime.of(20, 0), LocalTime.of(2, 0));

        assertTrue(ShiftReservationTiming.isSlotInProgress(
            slot,
            tuesday,
            LocalDateTime.of(tuesday.plusDays(1), LocalTime.of(1, 30))
        ));
        org.junit.jupiter.api.Assertions.assertEquals(
            LocalDateTime.of(tuesday.plusDays(1), LocalTime.of(2, 0)),
            ShiftReservationTiming.slotEnd(slot, tuesday)
        );
    }

    private static PoolShiftSlot slot(LocalDate date, LocalTime start, LocalTime end) {
        PoolShiftSlot slot = new PoolShiftSlot();
        slot.setDayOfWeek(date.getDayOfWeek());
        slot.setStartTime(start);
        slot.setEndTime(end);
        return slot;
    }

    private static ShiftReservation reservation(LocalDate date, LocalTime start, LocalDateTime createdAt) {
        PoolShiftSlot slot = slot(date, start, start.plusHours(2));

        ShiftReservation reservation = new ShiftReservation();
        reservation.setServiceDate(date);
        reservation.setSlot(slot);
        reservation.setCreatedAt(createdAt);
        return reservation;
    }

    private static void assertEqualsTime(LocalDateTime expected, LocalDateTime actual) {
        org.junit.jupiter.api.Assertions.assertEquals(expected, actual);
    }
}
