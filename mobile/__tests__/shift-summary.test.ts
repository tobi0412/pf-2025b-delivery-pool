import { summarizeShiftBookings, upcomingShiftBookings } from '../src/utils/shift-summary';
import { RiderShiftBooking } from '../src/services/shift.service';

function booking(partial: Partial<RiderShiftBooking> & Pick<RiderShiftBooking, 'service_date'>): RiderShiftBooking {
  return {
    id: 1,
    rider_id: 1,
    rider_name: 'Test',
    pool_id: 1,
    slot_id: 1,
    service_date: partial.service_date,
    start_time: partial.start_time ?? '12:00:00',
    end_time: partial.end_time ?? '14:00:00',
    slot_label: null,
    status: partial.status ?? 'BOOKED',
    late_cancel: false,
    checked_in_at: partial.checked_in_at,
    checked_out_at: partial.checked_out_at,
    ...partial,
  };
}

describe('shift-summary', () => {
  it('indica turno activo', () => {
    const text = summarizeShiftBookings([
      booking({
        service_date: new Date().toISOString().slice(0, 10),
        checked_in_at: '2026-05-21T10:00:00Z',
      }),
    ]);
    expect(text).toMatch(/^En turno ·/);
  });

  it('indica check-in pendiente hoy', () => {
    const today = new Date().toISOString().slice(0, 10);
    const text = summarizeShiftBookings([
      booking({ service_date: today, start_time: '18:00:00', end_time: '20:00:00' }),
    ]);
    expect(text).toContain('iniciá check-in');
  });

  it('filtra franjas futuras reservadas', () => {
    const today = new Date().toISOString().slice(0, 10);
    const past = new Date();
    past.setDate(past.getDate() - 2);
    const future = new Date();
    future.setDate(future.getDate() + 3);
    const list = upcomingShiftBookings([
      booking({ service_date: past.toISOString().slice(0, 10), status: 'COMPLETED' }),
      booking({ service_date: future.toISOString().slice(0, 10) }),
      booking({ service_date: today, status: 'CANCELLED' }),
    ]);
    expect(list).toHaveLength(1);
    expect(list[0].service_date).toBe(future.toISOString().slice(0, 10));
  });
});
