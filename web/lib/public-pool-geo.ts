/** Radio operativo público para autocompletado (sin JWT). */

export interface PoolGeoCircle {
  lat: number
  lon: number
  radiusMeters: number
}

export async function fetchPublicPoolGeo(apiBaseUrl: string, poolId: number): Promise<PoolGeoCircle | null> {
  const base = apiBaseUrl.replace(/\/$/, "")
  try {
    const res = await fetch(`${base}/api/public/pools/${poolId}/geo`)
    if (!res.ok) return null
    const j = (await res.json()) as {
      center_latitude?: number | null
      center_longitude?: number | null
      operation_radius_meters?: number | null
    }
    const lat = j.center_latitude
    const lon = j.center_longitude
    const r = j.operation_radius_meters
    if (lat == null || lon == null || r == null) return null
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(r) || r <= 0) return null
    return { lat, lon, radiusMeters: r }
  } catch {
    return null
  }
}
