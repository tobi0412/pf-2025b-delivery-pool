import { ShiftSlotAvailability } from '../services/shift.service';

export function formatShiftTime(t: string): string {
  return t?.length >= 5 ? t.slice(0, 5) : t;
}

export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Fecha calendario local (no UTC) para comparar con service_date del API. */
export function todayLocalIso(): string {
  return formatLocalDate(new Date());
}

const CHECK_IN_WINDOW_MINUTES = 15;

function slotDateTime(serviceDate: string, time: string): Date {
  const [h, m, s] = time.split(':').map((x) => parseInt(x, 10));
  const d = new Date(serviceDate + 'T12:00:00');
  d.setHours(h || 0, m || 0, s || 0, 0);
  return d;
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
  const earliest = new Date(start.getTime() - CHECK_IN_WINDOW_MINUTES * 60_000);
  return now >= earliest && now < end;
}

export function shiftSlotKey(s: Pick<ShiftSlotAvailability, 'slot_id' | 'service_date'>): string {
  return `${s.slot_id}-${s.service_date}`;
}

export function uniqueBookingRequests(
  requests: { slot_id: number; service_date: string }[]
): { slot_id: number; service_date: string }[] {
  const seen = new Set<string>();
  const unique: { slot_id: number; service_date: string }[] = [];
  for (const req of requests) {
    const key = `${req.slot_id}|${req.service_date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(req);
  }
  return unique;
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
