import { ShiftSlotAvailability } from '../services/shift.service';

export function isActiveShiftReservation(booking: {
  checked_in?: boolean;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
}): boolean {
  return Boolean(booking.checked_in_at ?? booking.checked_in) && !booking.checked_out_at;
}

export function formatShiftTime(t: string): string {
  return t?.length >= 5 ? t.slice(0, 5) : t;
}

export function formatLocalDate(d: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${byType.year}-${byType.month}-${byType.day}`;
}

/** Fecha calendario local (no UTC) para comparar con service_date del API. */
export function todayLocalIso(): string {
  return formatLocalDate(new Date());
}

const CHECK_IN_WINDOW_MINUTES = 15;

function slotDateTime(serviceDate: string, time: string): Date {
  return new Date(`${serviceDate}T${time.length === 5 ? `${time}:00` : time}-03:00`);
}

/** Alineado con app.shifts.check-in-window-minutes-before-start del backend. */
export function isWithinCheckInWindow(
  serviceDate: string,
  startTime: string,
  endTime: string,
  now = new Date()
): boolean {
  const start = slotDateTime(serviceDate, startTime);
  const end = slotDateTime(serviceDate, endTime);
  if (end <= start) end.setDate(end.getDate() + 1);
  const earliest = new Date(start.getTime() - CHECK_IN_WINDOW_MINUTES * 60_000);
  return now >= earliest && now < end;
}

export function shiftSlotKey(s: { slot_id: number }): string {
  return String(s.slot_id);
}

export function uniqueBookingRequests(
  requests: { slot_id: number }[]
): { slot_id: number }[] {
  const seen = new Set<string>();
  const unique: { slot_id: number }[] = [];
  for (const req of requests) {
    const key = String(req.slot_id);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ slot_id: req.slot_id });
  }
  return unique;
}

const DAY_LABELS: Record<string, string> = {
  MONDAY: 'Lunes',
  TUESDAY: 'Martes',
  WEDNESDAY: 'Miércoles',
  THURSDAY: 'Jueves',
  FRIDAY: 'Viernes',
  SATURDAY: 'Sábado',
  SUNDAY: 'Domingo',
};

export function formatShiftWeekday(dayOfWeek: string | null | undefined, serviceDate?: string): string {
  if (dayOfWeek && DAY_LABELS[dayOfWeek]) return DAY_LABELS[dayOfWeek];
  if (!serviceDate) return 'Turno puntual';
  return new Date(serviceDate + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'long' });
}

export function defaultAvailabilityRange(): { from: string; to: string } {
  const from = new Date();
  const to = new Date();
  to.setDate(to.getDate() + 14);
  return {
    from: formatLocalDate(from),
    to: formatLocalDate(to),
  };
}
