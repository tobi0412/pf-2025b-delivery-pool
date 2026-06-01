import axios from 'axios';
import { checkoutShiftReservation } from '../src/utils/shift-checkout';
import { shiftApi } from '../src/services/shift.service';

jest.mock('../src/services/shift.service', () => ({
  shiftApi: {
    myReservations: jest.fn(),
    checkOut: jest.fn(),
    invalidateReservationsCache: jest.fn(),
  },
}));

const mockedShiftApi = shiftApi as jest.Mocked<typeof shiftApi>;

function reservation(partial: {
  id: number;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
}) {
  return {
    id: partial.id,
    rider_id: 1,
    rider_name: 'Juan',
    pool_id: 1,
    slot_id: 1,
    service_date: '2026-06-01',
    start_time: '09:00:00',
    end_time: '12:00:00',
    slot_label: null,
    checked_in: Boolean(partial.checked_in_at),
    checked_in_at: partial.checked_in_at ?? null,
    checked_out_at: partial.checked_out_at ?? null,
  };
}

describe('checkoutShiftReservation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('detecta turno ya cerrado antes de llamar al API', async () => {
    mockedShiftApi.myReservations.mockResolvedValue([
      reservation({ id: 7, checked_in_at: null }),
    ]);

    const result = await checkoutShiftReservation(7);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('already_closed');
    }
    expect(mockedShiftApi.checkOut).not.toHaveBeenCalled();
  });

  it('propaga mensaje del backend cuando hay pedidos activos', async () => {
    mockedShiftApi.myReservations.mockResolvedValue([
      reservation({ id: 7, checked_in_at: '2026-06-01T09:00:00' }),
    ]);
    mockedShiftApi.checkOut.mockRejectedValue(
      new axios.AxiosError(
        'Request failed with status code 409',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        {
          status: 409,
          statusText: 'Conflict',
          headers: {},
          config: {} as never,
          data: {
            message: 'Tenés 1 pedido asignado o en camino. Finalizalo antes de cerrar el turno.',
          },
        }
      )
    );

    const result = await checkoutShiftReservation(7);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('blocked');
      expect(result.message).toContain('pedido');
    }
  });
});
