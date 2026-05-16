/**
 * GeoJSON Feature devuelta por Geoapify autocomplete (`placeSelect`).
 */
export function latLonFromGeoapifyPlace(value: unknown): { lat: number; lon: number } | null {
  if (!value || typeof value !== "object") return null
  const geom = (value as { geometry?: { coordinates?: unknown } }).geometry
  const c = geom?.coordinates
  if (!Array.isArray(c) || c.length < 2) return null
  const lon = Number(c[0])
  const lat = Number(c[1])
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  return { lat, lon }
}
