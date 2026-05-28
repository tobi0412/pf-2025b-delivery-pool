/**
 * Punto guardado en backend (ej. tras seleccionar lugar en Geoapify).
 * Si falta o no es finito, el caller puede hacer fallback a geocodificar por texto.
 */
export function latLonTupleFromStored(
  lat: number | null | undefined,
  lon: number | null | undefined,
): [number, number] | null {
  if (lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return null
  }
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return null
  }
  return [lat, lon]
}
