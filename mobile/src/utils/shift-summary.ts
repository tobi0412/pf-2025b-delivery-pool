import { ShiftReservation } from '../services/shift.service';
import { formatShiftTime, isActiveShiftReservation, todayLocalIso } from './shift-format';

function formatBookingDate(serviceDate: string): string {
  return new Date(serviceDate + 'T12:00:00').toLocaleDateString('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function formatBookingSlot(b: ShiftReservation): string {
  const time = `${formatShiftTime(b.start_time)}–${formatShiftTime(b.end_time)}`;
  return `${formatBookingDate(b.service_date)} · ${time}`;
}

/** Próximas franjas reservadas (máx. `limit`), ordenadas por fecha. */
export function upcomingShiftBookings(
  bookings: ShiftReservation[],
  limit = 5
): ShiftReservation[] {
  const today = todayLocalIso();
  return bookings
   .filter((b) => b.service_date >= today)
    .sort((a, b) => a.service_date.localeCompare(b.service_date))
    .slice(0, limit);
}

/** Texto corto para el botón «Gestionar turnos» en el home. */
export function summarizeShiftBookings(bookings: ShiftReservation[]): string {
  const active = bookings.find(isActiveShiftReservation);
  if (active) {
    return `En turno · ${formatShiftTime(active.start_time)}–${formatShiftTime(active.end_time)}`;
  }

  const today = todayLocalIso();
  const checkInToday = bookings.find((b) => b.service_date === today && !isActiveShiftReservation(b));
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
