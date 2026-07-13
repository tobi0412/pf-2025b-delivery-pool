import api from '../src/services/api.service';
import { riderProfileApi } from '../src/services/rider-profile.service';

jest.mock('../src/services/api.service', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
  },
}));

const mockApi = api as jest.Mocked<typeof api>;

const rider = {
  id: 7,
  first_name: 'Ana',
  surname: 'Rider',
  email: 'ana@test.com',
  phone: '111',
  identification: '123',
  type: 'MOTORCYCLE' as const,
  license_plate: 'ABC123',
  active: true,
  latitude: -34.6,
  longitude: -58.38,
  pool_id: 2,
  payout_cbu: '1234567890123456789012',
  payout_alias: 'ana.rider',
};

describe('rider-profile.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('obtenerMe devuelve perfil del JWT', async () => {
    mockApi.get.mockResolvedValue({ data: rider });
    await expect(riderProfileApi.obtenerMe()).resolves.toEqual(rider);
    expect(mockApi.get).toHaveBeenCalledWith('/riders/me');
  });

  it('obtenerPorId consulta rider por id', async () => {
    mockApi.get.mockResolvedValue({ data: rider });
    await riderProfileApi.obtenerPorId(7);
    expect(mockApi.get).toHaveBeenCalledWith('/riders/7');
  });

  it('actualizarUbicacion hace PATCH location', async () => {
    mockApi.patch.mockResolvedValue({});
    await riderProfileApi.actualizarUbicacion(7, -34.61, -58.39);
    expect(mockApi.patch).toHaveBeenCalledWith('/riders/7/location', {
      latitude: -34.61,
      longitude: -58.39,
    });
  });

  it('obtenerSaldoEfectivo consulta cash-balance', async () => {
    const balance = {
      current_cash_amount: 500,
      cash_limit: 2000,
      cash_settlement_blocked: false,
      settlement_required: false,
    };
    mockApi.get.mockResolvedValue({ data: balance });
    await expect(riderProfileApi.obtenerSaldoEfectivo(7)).resolves.toEqual(balance);
  });

  it('vincularCuentaSupabase llama link-account', async () => {
    mockApi.post.mockResolvedValue({});
    await riderProfileApi.vincularCuentaSupabase();
    expect(mockApi.post).toHaveBeenCalledWith('/riders/link-account');
  });

  it('leavePool abandona el pool actual', async () => {
    mockApi.post.mockResolvedValue({});
    await riderProfileApi.leavePool();
    expect(mockApi.post).toHaveBeenCalledWith('/riders/me/leave-pool');
  });
});
