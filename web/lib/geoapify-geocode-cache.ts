const STORAGE_KEY = "deliverypool_geoapify_geocode_v1"
const MAX_ENTRIES = 120
const TTL_MS = 7 * 24 * 60 * 60 * 1000

type CacheStore = Record<
  string,
  {
    lat: number
    lon: number
    exp: number
  }
>

function loadStore(): CacheStore {
  if (typeof window === "undefined") return {}
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as CacheStore
  } catch {
    return {}
  }
}

function saveStore(store: CacheStore) {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    /* quota / modo privado */
  }
}

function prune(store: CacheStore): CacheStore {
  const now = Date.now()
  const next: CacheStore = {}
  for (const [k, v] of Object.entries(store)) {
    if (v && typeof v.exp === "number" && v.exp > now && Number.isFinite(v.lat) && Number.isFinite(v.lon)) {
      next[k] = v
    }
  }
  const keys = Object.keys(next)
  if (keys.length <= MAX_ENTRIES) {
    return next
  }
  keys.sort((a, b) => next[a].exp - next[b].exp)
  const drop = keys.length - MAX_ENTRIES
  const trimmed: CacheStore = {}
  for (let i = drop; i < keys.length; i++) {
    trimmed[keys[i]] = next[keys[i]]
  }
  return trimmed
}

export function normalizeGeocodeQuery(address: string): string {
  return address.trim().replace(/\s+/g, " ").toLowerCase()
}

export function lookupGeocodeTuple(normalizedAddress: string): [number, number] | null {
  const key = normalizedAddress
  if (!key) return null
  const store = prune(loadStore())
  const hit = store[key]
  if (!hit || hit.exp <= Date.now()) return null
  return [hit.lat, hit.lon]
}

export function storeGeocodeTuple(normalizedAddress: string, lat: number, lon: number): void {
  if (!normalizedAddress) return
  const store = prune(loadStore())
  store[normalizedAddress] = { lat, lon, exp: Date.now() + TTL_MS }
  saveStore(prune(store))
}

/**
 * Geocoding Geoapify (/v1/geocode/search) con deduplicación entre visitas/pestañas (localStorage).
 */
export async function geocodeAddressWithLocalCache(
  address: string,
  apiKey: string,
  limit = 1,
): Promise<[number, number] | null> {
  const q = normalizeGeocodeQuery(address)
  if (!q || !apiKey) return null
  const cached = lookupGeocodeTuple(q)
  if (cached) return cached
  try {
    const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(address.trim())}&apiKey=${encodeURIComponent(apiKey)}&limit=${limit}`
    const response = await fetch(url)
    if (!response.ok) return null
    const data = await response.json()
    if (data.features && data.features.length > 0) {
      const [lon, lat] = data.features[0].geometry.coordinates
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        storeGeocodeTuple(q, lat, lon)
        return [lat, lon]
      }
    }
    return null
  } catch {
    return null
  }
}
