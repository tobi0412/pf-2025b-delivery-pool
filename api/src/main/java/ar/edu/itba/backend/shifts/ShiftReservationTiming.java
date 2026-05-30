package ar.edu.itba.backend.shifts;

import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.model.ShiftReservation;

import java.time.LocalDate;
import java.time.LocalDateTime;

public final class ShiftReservationTiming {

    private ShiftReservationTiming() {
    }

    public static LocalDateTime slotStart(PoolShiftSlot slot, LocalDate serviceDate) {
        return LocalDateTime.of(serviceDate, slot.getStartTime());
    }

    public static LocalDateTime slotEnd(PoolShiftSlot slot, LocalDate serviceDate) {
        return LocalDateTime.of(serviceDate, slot.getEndTime());
    }

    /** Turno en curso: inicio <= now < fin. */
    public static boolean isSlotInProgress(PoolShiftSlot slot, LocalDate serviceDate, LocalDateTime now) {
        LocalDateTime start = slotStart(slot, serviceDate);
        LocalDateTime end = slotEnd(slot, serviceDate);
        return !now.isBefore(start) && now.isBefore(end);
    }

    /** Misma ventana que el check-in manual: desde N min antes del inicio hasta el fin del slot. */
    public static boolean isWithinCheckInWindow(
        PoolShiftSlot slot,
        LocalDate serviceDate,
        LocalDateTime now,
        int minutesBeforeStart
    ) {
        LocalDateTime start = slotStart(slot, serviceDate);
        LocalDateTime end = slotEnd(slot, serviceDate);
        LocalDateTime earliest = start.minusMinutes(minutesBeforeStart);
        return !now.isBefore(earliest) && now.isBefore(end);
    }

    /**
     * Fin de la ventana antes de marcar no-show.
     * max(inicio + graceAfterStart, reserva + graceAfterBooking) cubre reservas tardías.
     */
    public static LocalDateTime noShowGraceEnd(
        ShiftReservation reservation,
        int graceAfterStartMinutes,
        int graceAfterBookingMinutes
    ) {
        PoolShiftSlot slot = reservation.getSlot();
        LocalDate serviceDate = reservation.getServiceDate();
        LocalDateTime fromStart = slotStart(slot, serviceDate).plusMinutes(graceAfterStartMinutes);
        LocalDateTime bookedAt = reservation.getCreatedAt() != null
            ? reservation.getCreatedAt()
            : slotStart(slot, serviceDate);
        LocalDateTime fromBooking = bookedAt.plusMinutes(graceAfterBookingMinutes);
        return fromStart.isAfter(fromBooking) ? fromStart : fromBooking;
    }

    public static boolean isPastNoShowGrace(
        ShiftReservation reservation,
        LocalDateTime now,
        int graceAfterStartMinutes,
        int graceAfterBookingMinutes
    ) {
        return !now.isBefore(noShowGraceEnd(reservation, graceAfterStartMinutes, graceAfterBookingMinutes));
    }
}
