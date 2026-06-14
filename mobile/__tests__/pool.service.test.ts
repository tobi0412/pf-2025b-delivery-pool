import api from '../src/services/api.service';
import { poolApi } from '../src/services/pool.service';
import { invalidateQueryPrefix } from '../src/services/query-cache';

jest.mock('../src/services/api.service', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    delete: jest.fn(),
  },
}));

jest.mock('../src/services/query-cache', () => ({
  cachedQuery: jest.fn((_key: string, fetcher: () => Promise<unknown>) => fetcher()),
  invalidateQueryPrefix: jest.fn(),
}));

const mockApi = api as jest.Mocked<typeof api>;

describe('pool.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('get obtiene pool por id', async () => {
    const pool = { id: 1, name: 'Centro', hourly_rate: 1000, active: true };
    mockApi.get.mockResolvedValue({ data: pool });
    await expect(poolApi.get(1)).resolves.toEqual(pool);
    expect(mockApi.get).toHaveBeenCalledWith('/pools/1');
  });

  it('terms obtiene términos del pool', async () => {
    const terms = { pool_id: 1, terms_version: 'v1', terms_text: 'Texto' };
    mockApi.get.mockResolvedValue({ data: terms });
    await expect(poolApi.terms(1)).resolves.toEqual(terms);
  });

  it('payoutInfo obtiene datos de cobro', async () => {
    const payout = { admin_payout_cbu: '123', admin_payout_alias: null, my_payout_cbu: null, my_payout_alias: null };
    mockApi.get.mockResolvedValue({ data: payout });
    await expect(poolApi.payoutInfo(1)).resolves.toEqual(payout);
  });

  it('myComplianceEventsPage parsea página cursor', async () => {
    const events = [{ id: 5, code: 'LATE', occurred_at: '2026-01-01' }];
    mockApi.get.mockResolvedValue({ data: { items: events, has_more: false } });
    const page = await poolApi.myComplianceEventsPage(null, 20);
    expect(page.items).toEqual(events);
  });

  it('myComplianceEventsPage con beforeId no usa caché', async () => {
    mockApi.get.mockResolvedValue({ data: [{ id: 3, code: 'X', occurred_at: '2026-01-01' }] });
    await poolApi.myComplianceEventsPage(10, 5);
    expect(mockApi.get).toHaveBeenCalledWith('/riders/me/compliance-events', {
      params: { limit: 5, before_id: 10 },
    });
  });

  it('discover consulta pools cercanos', async () => {
    mockApi.get.mockResolvedValue({ data: [{ pool_id: 1, name: 'Pool', distance_meters: 100 }] });
    await poolApi.discover(-34.6, -58.38);
    expect(mockApi.get).toHaveBeenCalledWith('/pools/discover', { params: { lat: -34.6, lon: -58.38 } });
  });

  it('createJoinRequest invalida caché de discover', async () => {
    const req = { id: 1, pool_id: 2, status: 'PENDING' };
    mockApi.post.mockResolvedValue({ data: req });
    await poolApi.createJoinRequest(2, { terms_version: 'v1', terms_accepted: true });
    expect(invalidateQueryPrefix).toHaveBeenCalledWith('pools:discover');
  });

  it('completeJoinRequest invalida join-requests y discover', async () => {
    mockApi.post.mockResolvedValue({ data: { id: 1 } });
    await poolApi.completeJoinRequest(2, 9, { terms_version: 'v1', terms_accepted: true });
    expect(invalidateQueryPrefix).toHaveBeenCalledWith('join-requests');
    expect(invalidateQueryPrefix).toHaveBeenCalledWith('pools:discover');
  });

  it('cancelJoinRequest elimina solicitud', async () => {
    mockApi.delete.mockResolvedValue({});
    await poolApi.cancelJoinRequest(2, 9);
    expect(mockApi.delete).toHaveBeenCalledWith('/pools/2/join-requests/9');
  });

  it('invalidatePoolCache invalida prefijo del pool', () => {
    poolApi.invalidatePoolCache(7);
    expect(invalidateQueryPrefix).toHaveBeenCalledWith('pool:7');
  });
});
