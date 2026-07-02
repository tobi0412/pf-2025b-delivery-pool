import { summarizeShiftBookings, upcomingShiftBookings } from '../src/utils/shift-summary';
import { ShiftReservation } from '../src/services/shift.service';
import { todayLocalIso } from '../src/utils/shift-format';

function reservation(partial: Partial<ShiftReservation> & Pick<ShiftReservation, 'service_date'>): ShiftReservation {
  return {
    id: partial.id ?? 1,
    rider_id: 1,
    rider_name: 'Juan',
    pool_id: 1,
    slot_id: 1,
    start_time: partial.start_time ?? '09:00:00',
    end_time: partial.end_time ?? '11:00:00',
    slot_label: null,
    checked_in: partial.checked_in ?? false,
    checked_in_at: partial.checked_in_at ?? null,
    checked_out_at: partial.checked_out_at ?? null,
    ...partial,
  };
}

describe('shift-summary', () => {
  it('summarizeShiftBookings highlights active check-in', () => {
    const text = summarizeShiftBookings([
      reservation({
        service_date: '2026-05-21',
        checked_in: true,
        checked_in_at: '2026-05-21T09:00:00',
      }),
    ]);
    expect(text).toContain('En turno');
  });

  it('summarizeShiftBookings shows today check-in hint', () => {
    const today = todayLocalIso();
    const text = summarizeShiftBookings([
      reservation({ service_date: today, start_time: '10:00:00', end_time: '12:00:00' }),
    ]);
    expect(text).toContain('Hoy');
    expect(text).toContain('check-in');
  });

  it('upcomingShiftBookings skips past dates', () => {
    const past = new Date();
    past.setDate(past.getDate() - 7);
    const list = upcomingShiftBookings([
      reservation({ service_date: past.toISOString().slice(0, 10) }),
      reservation({ service_date: '2099-01-01' }),
    ]);
    expect(list).toHaveLength(1);
    expect(list[0].service_date).toBe('2099-01-01');
  });
});
