jest.mock('axios', () => {
  const mockShiftApi = {
    get: jest.fn(),
    post: jest.fn(),
    delete: jest.fn(),
    interceptors: { request: { use: jest.fn() } },
  };
  return {
    __esModule: true,
    default: {
      create: jest.fn(() => mockShiftApi),
    },
    create: jest.fn(() => mockShiftApi),
  };
});

jest.mock('../src/services/query-cache', () => ({
  cachedQuery: jest.fn((_key: string, fetcher: () => Promise<unknown>) => fetcher()),
  invalidateQuery: jest.fn(),
}));

import axios from 'axios';
import { shiftApi } from '../src/services/shift.service';
import { invalidateQuery } from '../src/services/query-cache';

function getMockShiftApi() {
  return (axios.create as jest.Mock).mock.results[0]?.value ?? (axios.create as jest.Mock)();
}

describe('shift.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('joinPreview consulta token de invitación', async () => {
    const mockShiftApi = getMockShiftApi();
    const preview = { pool_id: 1, pool_name: 'Pool', invitee_type: 'RIDER', terms_version: 'v1', terms_text: null };
    mockShiftApi.get.mockResolvedValue({ data: preview });
    await expect(shiftApi.joinPreview('abc-token')).resolves.toEqual(preview);
    expect(mockShiftApi.get).toHaveBeenCalledWith('/pools/join-preview', { params: { token: 'abc-token' } });
  });

  it('availability incluye invitation_token opcional', async () => {
    const mockShiftApi = getMockShiftApi();
    mockShiftApi.get.mockResolvedValue({ data: [] });
    await shiftApi.availability(1, '2026-06-01', '2026-06-14', 'tok');
    expect(mockShiftApi.get).toHaveBeenCalledWith('/pools/1/shift-slots/availability', {
      params: { from: '2026-06-01', to: '2026-06-14', invitation_token: 'tok' },
    });
  });

  it('joinPool envía reservas únicas e invalida caché', async () => {
    const mockShiftApi = getMockShiftApi();
    mockShiftApi.post.mockResolvedValue({});
    await shiftApi.joinPool('tok', [{ slot_id: 1 }, { slot_id: 1 }], { terms_version: 'v1', terms_accepted: true });
    expect(mockShiftApi.post).toHaveBeenCalledWith('/riders/me/join-pool', {
      invitation_token: 'tok',
      reservation_requests: [{ slot_id: 1 }],
      terms_version: 'v1',
      terms_accepted: true,
    });
    expect(invalidateQuery).toHaveBeenCalledWith('shift-reservations');
  });

  it('myReservations obtiene reservas del rider', async () => {
    const mockShiftApi = getMockShiftApi();
    mockShiftApi.get.mockResolvedValue({ data: [{ id: 1, slot_id: 2 }] });
    await shiftApi.myReservations();
    expect(mockShiftApi.get).toHaveBeenCalledWith('/riders/me/shift-reservations');
  });

  it('checkIn y checkOut invalidan caché', async () => {
    const mockShiftApi = getMockShiftApi();
    mockShiftApi.post.mockResolvedValue({ data: { id: 1, checked_in: true } });
    await shiftApi.checkIn(5, { latitude: -34.6, longitude: -58.38 });
    await shiftApi.checkOut(5);
    expect(invalidateQuery).toHaveBeenCalledTimes(2);
  });

  it('createReservation y createReservations invalidan caché', async () => {
    const mockShiftApi = getMockShiftApi();
    mockShiftApi.post.mockResolvedValue({ data: { id: 1 } });
    await shiftApi.createReservation(1, 3);
    await shiftApi.createReservations(1, [{ slot_id: 4 }, { slot_id: 4 }]);
    expect(invalidateQuery).toHaveBeenCalledTimes(2);
  });

  it('cancelReservation y cancelBooking eliminan reserva', async () => {
    const mockShiftApi = getMockShiftApi();
    mockShiftApi.delete.mockResolvedValue({});
    await shiftApi.cancelReservation(9);
    await shiftApi.cancelBooking(10);
    expect(mockShiftApi.delete).toHaveBeenCalledWith('/shift-reservations/9');
    expect(mockShiftApi.delete).toHaveBeenCalledWith('/shift-reservations/10');
  });

  it('myHistory consulta historial por rango', async () => {
    const mockShiftApi = getMockShiftApi();
    mockShiftApi.get.mockResolvedValue({ data: [] });
    await shiftApi.myHistory('2026-06-01', '2026-06-07');
    expect(mockShiftApi.get).toHaveBeenCalledWith('/riders/me/shift-history', {
      params: { from: '2026-06-01', to: '2026-06-07' },
    });
  });
});
