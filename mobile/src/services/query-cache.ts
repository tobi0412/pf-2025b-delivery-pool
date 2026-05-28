type CacheEntry<T> = { data: T; fetchedAt: number };

const store = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

const DEFAULT_TTL_MS = 45_000;

export type CachedQueryOptions = {
  ttlMs?: number;
  force?: boolean;
};

export function getCachedQuery<T>(key: string, maxAgeMs = DEFAULT_TTL_MS): T | null {
  const entry = store.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > maxAgeMs) return null;
  return entry.data;
}

export async function cachedQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  options?: CachedQueryOptions
): Promise<T> {
  const ttl = options?.ttlMs ?? DEFAULT_TTL_MS;
  const force = options?.force ?? false;

  if (!force) {
    const hit = getCachedQuery<T>(key, ttl);
    if (hit != null) return hit;
    const pending = inflight.get(key) as Promise<T> | undefined;
    if (pending) return pending;
  }

  const promise = fetcher()
    .then((data) => {
      store.set(key, { data, fetchedAt: Date.now() });
      inflight.delete(key);
      return data;
    })
    .catch((err) => {
      inflight.delete(key);
      throw err;
    });

  inflight.set(key, promise);
  return promise;
}

export function invalidateQuery(key: string): void {
  store.delete(key);
  inflight.delete(key);
}

export function invalidateQueryPrefix(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      invalidateQuery(key);
    }
  }
}
