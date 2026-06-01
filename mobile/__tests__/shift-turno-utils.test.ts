import { resolveShiftTurnoCard } from '../src/utils/shift-turno-utils';
import { ShiftReservation } from '../src/services/shift.service';

function reservation(
  partial: Partial<ShiftReservation> & Pick<ShiftReservation, 'service_date'>
): ShiftReservation {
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

describe('resolveShiftTurnoCard', () => {
  it('muestra turno en curso cuando hay check-in automático', () => {
    const model = resolveShiftTurnoCard([
      reservation({
        service_date: '2026-06-01',
        checked_in: true,
        checked_in_at: '2026-06-01T09:05:00',
        start_time: '09:00:00',
        end_time: '12:00:00',
      }),
    ]);

    expect(model.title).toBe('Turno en curso');
    expect(model.action).toBe('check_out');
  });

  it('no cae en sin turnos cuando checked_in_at está seteado', () => {
    const model = resolveShiftTurnoCard([
      reservation({
        service_date: '2099-01-05',
        checked_in: false,
        checked_in_at: '2026-06-01T10:00:00',
        start_time: '10:00:00',
        end_time: '14:00:00',
      }),
    ]);

    expect(model.title).toBe('Turno en curso');
    expect(model.action).toBe('check_out');
  });
});
