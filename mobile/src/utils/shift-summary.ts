import { RiderShiftBooking } from '../services/shift.service';
import { formatShiftTime } from './shift-format';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatBookingDate(serviceDate: string): string {
  return new Date(serviceDate + 'T12:00:00').toLocaleDateString('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function formatBookingSlot(b: RiderShiftBooking): string {
  const time = `${formatShiftTime(b.start_time)}–${formatShiftTime(b.end_time)}`;
  return `${formatBookingDate(b.service_date)} · ${time}`;
}

/** Próximas franjas reservadas (máx. `limit`), ordenadas por fecha. */
export function upcomingShiftBookings(
  bookings: RiderShiftBooking[],
  limit = 5
): RiderShiftBooking[] {
  const today = todayIso();
  return bookings
    .filter(
      (b) =>
        b.status === 'BOOKED' &&
        b.service_date >= today &&
        (!b.checked_out_at || (b.checked_in_at && !b.checked_out_at))
    )
    .sort((a, b) => a.service_date.localeCompare(b.service_date))
    .slice(0, limit);
}

/** Texto corto para el botón «Gestionar turnos» en el home. */
export function summarizeShiftBookings(bookings: RiderShiftBooking[]): string {
  const active = bookings.find(
    (b) => b.checked_in_at && !b.checked_out_at && b.status === 'BOOKED'
  );
  if (active) {
    return `En turno · ${formatShiftTime(active.start_time)}–${formatShiftTime(active.end_time)}`;
  }

  const today = todayIso();
  const checkInToday = bookings.find(
    (b) =>
      b.service_date === today &&
      b.status === 'BOOKED' &&
      !b.checked_in_at
  );
  if (checkInToday) {
    return `Hoy ${formatShiftTime(checkInToday.start_time)}–${formatShiftTime(checkInToday.end_time)} · iniciá check-in`;
  }

  const upcoming = upcomingShiftBookings(bookings, 10);
  if (upcoming.length === 0) {
    return 'Sin turnos próximos';
  }
  if (upcoming.length === 1) {
    return `Próximo: ${formatBookingSlot(upcoming[0])}`;
  }
  const next = upcoming[0];
  return `${upcoming.length} turnos · próximo ${formatBookingDate(next.service_date)}`;
}

export { formatBookingSlot };
