import { ShiftSlotAvailability } from '../services/shift.service';

export function formatShiftTime(t: string): string {
  return t?.length >= 5 ? t.slice(0, 5) : t;
}

export function shiftSlotKey(s: Pick<ShiftSlotAvailability, 'slot_id' | 'service_date'>): string {
  return `${s.slot_id}-${s.service_date}`;
}

export function defaultAvailabilityRange(): { from: string; to: string } {
  const from = new Date();
  const to = new Date();
  to.setDate(to.getDate() + 14);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}
