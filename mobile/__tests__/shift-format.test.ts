import { defaultAvailabilityRange, formatShiftTime, shiftSlotKey, uniqueBookingRequests } from '../src/utils/shift-format';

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
});
