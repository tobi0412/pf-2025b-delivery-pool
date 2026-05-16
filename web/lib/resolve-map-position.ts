import { geocodeAddressWithLocalCache } from "@/lib/geoapify-geocode-cache"
import { latLonTupleFromStored } from "@/lib/lat-lon"

export type ResolvedMapPositionSource = "stored" | "geocode"

/** Resultado del mapa: coords de BD o geocode en cliente (este último debe persistirse vía PATCH si se desea BD). */
export type ResolvedMapPosition = {
  coords: [number, number]
  source: ResolvedMapPositionSource
}

/**
 * Punto estable en mapa: coordenadas persistidas en API primero; si faltan,
 * un solo geocode vía Geoapify pero con caché localStorage (no repetir en cada render del mapa).
 */
export async function resolveMapPositionWithOptionalGeocode(params: {
  address: string
  latitude?: number | null
  longitude?: number | null
  apiKey: string
}): Promise<ResolvedMapPosition | null> {
  const stored = latLonTupleFromStored(params.latitude, params.longitude)
  if (stored) return { coords: stored, source: "stored" }
  const addr = params.address?.trim()
  if (!addr || !params.apiKey) return null
  const geocoded = await geocodeAddressWithLocalCache(addr, params.apiKey)
  if (!geocoded) return null
  return { coords: geocoded, source: "geocode" }
}
