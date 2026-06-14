import api from '../src/services/api.service';
import { liquidationApi } from '../src/services/liquidation.service';

jest.mock('../src/services/api.service', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
}));

const mockApi = api as jest.Mocked<typeof api>;

describe('liquidation.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('listByPool obtiene liquidaciones del pool', async () => {
    const rows = [{ id: 1, pool_id: 2, period_start: '2026-01-01', period_end: '2026-01-07', status: 'OPEN' }];
    mockApi.get.mockResolvedValue({ data: rows });
    await expect(liquidationApi.listByPool(2)).resolves.toEqual(rows);
    expect(mockApi.get).toHaveBeenCalledWith('/liquidations/pool/2');
  });

  it('honorarios obtiene preview de honorarios', async () => {
    const preview = {
      pool_id: 2,
      liquidation_id: 1,
      period_start: '2026-01-01',
      period_end: '2026-01-07',
      costo_total_pool: 10000,
      reconciliation_ok: true,
      preview: true,
      riders: [],
      adjustments: [],
    };
    mockApi.get.mockResolvedValue({ data: preview });
    await expect(liquidationApi.honorarios(1)).resolves.toEqual(preview);
    expect(mockApi.get).toHaveBeenCalledWith('/liquidations/1/honorarios');
  });
});
