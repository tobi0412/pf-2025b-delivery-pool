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
        LocalDateTime end = LocalDateTime.of(serviceDate, slot.getEndTime());
        return slot.getEndTime().isAfter(slot.getStartTime()) ? end : end.plusDays(1);
    }

    public static LocalDateTime slotStart(ShiftReservation reservation) {
        return LocalDateTime.of(reservation.getServiceDate(), scheduledStart(reservation));
    }

    public static LocalDateTime slotEnd(ShiftReservation reservation) {
        LocalDateTime end = LocalDateTime.of(reservation.getServiceDate(), scheduledEnd(reservation));
        return scheduledEnd(reservation).isAfter(scheduledStart(reservation))
            ? end
            : end.plusDays(1);
    }

    public static long scheduledMinutes(ShiftReservation reservation) {
        return java.time.Duration.between(slotStart(reservation), slotEnd(reservation)).toMinutes();
    }

    private static java.time.LocalTime scheduledStart(ShiftReservation reservation) {
        return reservation.getScheduledStartTime() != null
            ? reservation.getScheduledStartTime()
            : reservation.getSlot().getStartTime();
    }

    private static java.time.LocalTime scheduledEnd(ShiftReservation reservation) {
        return reservation.getScheduledEndTime() != null
            ? reservation.getScheduledEndTime()
            : reservation.getSlot().getEndTime();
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

    public static boolean isWithinCheckInWindow(
        ShiftReservation reservation,
        LocalDateTime now,
        int minutesBeforeStart
    ) {
        LocalDateTime start = slotStart(reservation);
        LocalDateTime end = slotEnd(reservation);
        return !now.isBefore(start.minusMinutes(minutesBeforeStart)) && now.isBefore(end);
    }

    public static boolean isInProgress(ShiftReservation reservation, LocalDateTime now) {
        return !now.isBefore(slotStart(reservation)) && now.isBefore(slotEnd(reservation));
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
        LocalDateTime fromStart = slotStart(reservation).plusMinutes(graceAfterStartMinutes);
        LocalDateTime bookedAt = reservation.getCreatedAt() != null
            ? reservation.getCreatedAt()
            : slotStart(reservation);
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
