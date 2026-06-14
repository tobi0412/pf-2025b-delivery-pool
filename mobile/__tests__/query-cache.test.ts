import {
  cachedQuery,
  getCachedQuery,
  invalidateQuery,
  invalidateQueryPrefix,
} from '../src/services/query-cache';

describe('query-cache', () => {
  beforeEach(() => {
    invalidateQueryPrefix('');
  });

  it('cachedQuery ejecuta fetcher y guarda resultado', async () => {
    const fetcher = jest.fn().mockResolvedValue({ ok: true });
    await expect(cachedQuery('k1', fetcher)).resolves.toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(getCachedQuery('k1')).toEqual({ ok: true });
  });

  it('cachedQuery reutiliza caché dentro del TTL', async () => {
    const fetcher = jest.fn().mockResolvedValue(42);
    await cachedQuery('k2', fetcher);
    await cachedQuery('k2', fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('cachedQuery force ignora caché', async () => {
    const fetcher = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    await cachedQuery('k3', fetcher);
    await expect(cachedQuery('k3', fetcher, { force: true })).resolves.toBe(2);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('invalidateQuery elimina entrada', async () => {
    await cachedQuery('k4', async () => 'x');
    invalidateQuery('k4');
    expect(getCachedQuery('k4')).toBeNull();
  });

  it('invalidateQueryPrefix elimina por prefijo', async () => {
    await cachedQuery('pool:1', async () => 1);
    await cachedQuery('pool:1:terms', async () => 2);
    await cachedQuery('other', async () => 3);
    invalidateQueryPrefix('pool:1');
    expect(getCachedQuery('pool:1')).toBeNull();
    expect(getCachedQuery('pool:1:terms')).toBeNull();
    expect(getCachedQuery('other')).toBe(3);
  });
});
