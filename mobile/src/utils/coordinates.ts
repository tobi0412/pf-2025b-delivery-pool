import type { Coordinates } from '../services/geocoding.service';

/** Coordenadas persistidas en API (ej. lugar elegido en geocoder). */
export function coordinatesFromStored(
  lat: number | null | undefined,
  lon: number | null | undefined,
): Coordinates | null {
  if (lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return null;
  }
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return null;
  }
  return { latitude: lat, longitude: lon };
}
