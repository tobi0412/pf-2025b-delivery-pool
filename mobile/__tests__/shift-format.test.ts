import {
  defaultAvailabilityRange,
  formatShiftTime,
  getShiftCheckInAvailability,
  isWithinCheckInWindow,
  shiftSlotKey,
  uniqueBookingRequests,
} from '../src/utils/shift-format';

describe('shift-format', () => {
  it('formatea hora HH:MM', () => {
    expect(formatShiftTime('09:30:00')).toBe('09:30');
    expect(formatShiftTime('9:05')).toBe('9:05');
  });

  it('genera clave recurrente por slot semanal', () => {
    expect(shiftSlotKey({ slot_id: 3 })).toBe('3');
  });

  it('rango de disponibilidad cubre 14 días', () => {
    const { from, to } = defaultAvailabilityRange();
    const start = new Date(from + 'T12:00:00');
    const end = new Date(to + 'T12:00:00');
    const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    expect(diffDays).toBe(14);
  });

  it('elimina requests duplicados de reserva', () => {
    expect(
      uniqueBookingRequests([
        { slot_id: 1 },
        { slot_id: 1 },
        { slot_id: 2 },
      ])
    ).toEqual([
      { slot_id: 1 },
      { slot_id: 2 },
    ]);
  });

  it('getShiftCheckInAvailability habilita check-in solo dentro de la ventana', () => {
    const booking = {
      service_date: '2026-07-03',
      start_time: '20:00:00',
      end_time: '23:00:00',
    };
    const duringWindow = new Date('2026-07-03T19:50:00-03:00');
    const beforeWindow = new Date('2026-07-03T10:00:00-03:00');

    expect(getShiftCheckInAvailability(booking, duringWindow).canCheckIn).toBe(true);
    expect(getShiftCheckInAvailability(booking, beforeWindow).canCheckIn).toBe(false);
    expect(getShiftCheckInAvailability(booking, beforeWindow).statusHint).toMatch(
      /Check-in disponible el/
    );
  });

  it('getShiftCheckInAvailability bloquea re-check-in cuando la próxima ocurrencia es futura', () => {
    const booking = {
      service_date: '2026-07-10',
      start_time: '20:00:00',
      end_time: '23:00:00',
    };
    const now = new Date('2026-07-03T21:00:00-03:00');

    const availability = getShiftCheckInAvailability(booking, now);
    expect(availability.canCheckIn).toBe(false);
    expect(availability.statusHint).toMatch(/Check-in disponible el/);
    expect(availability.statusHint).toMatch(/19:45/);
  });

  it('isWithinCheckInWindow respeta fin de slot nocturno', () => {
    expect(
      isWithinCheckInWindow('2026-06-03', '22:00:00', '02:00:00', new Date('2026-06-04T01:00:00-03:00'))
    ).toBe(true);
    expect(
      isWithinCheckInWindow('2026-06-03', '22:00:00', '02:00:00', new Date('2026-06-04T03:00:00-03:00'))
    ).toBe(false);
  });
});
