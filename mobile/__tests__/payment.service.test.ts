import api from '../src/services/api.service';
import { paymentApi } from '../src/services/payment.service';

jest.mock('../src/services/api.service', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

const mockApi = api as jest.Mocked<typeof api>;

describe('payment.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('createCashSettlement envía POST cash-settlement', async () => {
    const record = { id: 1, amount: 500, status: 'PENDING' as const };
    mockApi.post.mockResolvedValue({ data: record });
    const body = { rider_id: 1, business_id: 2, amount: 500 };
    await expect(paymentApi.createCashSettlement(body)).resolves.toEqual(record);
    expect(mockApi.post).toHaveBeenCalledWith('/payments/cash-settlement', body);
  });

  it('liquidarEfectivo delega en createCashSettlement', async () => {
    const record = { id: 2, amount: 100, status: 'CONFIRMED' as const };
    mockApi.post.mockResolvedValue({ data: record });
    await expect(
      paymentApi.liquidarEfectivo({ rider_id: 1, business_id: 2, amount: 100 }),
    ).resolves.toEqual(record);
  });

  it('listMyCashSettlements obtiene historial del rider', async () => {
    mockApi.get.mockResolvedValue({ data: [{ id: 1 }] });
    await paymentApi.listMyCashSettlements();
    expect(mockApi.get).toHaveBeenCalledWith('/riders/me/cash-settlements');
  });

  it('getSettlementSuggestion consulta sugerencia', async () => {
    const suggestion = {
      suggested_business_id: 3,
      suggested_business_name: 'Café',
      reason: 'NEXT_PICKUP' as const,
      message: 'Próximo retiro',
      active_order_id: null,
      amount_suggested: null,
    };
    mockApi.get.mockResolvedValue({ data: suggestion });
    await expect(paymentApi.getSettlementSuggestion()).resolves.toEqual(suggestion);
  });

  it('fetchSettlementBusinesses combina pedidos y pagos', async () => {
    mockApi.get
      .mockResolvedValueOnce({
        data: [
          {
            id: 10,
            business: { id: 5, name: 'Panadería', address: 'Calle 1' },
          },
        ],
      })
      .mockResolvedValueOnce({ data: [{ id: 1, business_id: 7, amount: 100 }] });
    const active = [
      {
        id: 11,
        business: { id: 3, name: 'Kiosco', address: 'Calle 2' },
      },
    ] as never[];
    const businesses = await paymentApi.fetchSettlementBusinesses(1, active);
    expect(businesses.map((b) => b.id).sort()).toEqual([3, 5, 7]);
  });

  it('fetchSettlementBusinesses tolera errores de API', async () => {
    mockApi.get.mockRejectedValueOnce(new Error('network'));
    mockApi.get.mockRejectedValueOnce(new Error('network'));
    const businesses = await paymentApi.fetchSettlementBusinesses(1);
    expect(businesses).toEqual([]);
  });
});
