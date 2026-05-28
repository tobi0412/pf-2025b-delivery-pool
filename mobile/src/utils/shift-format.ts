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
