import type { Coordinates } from '../services/geocoding.service';

const EARTH_RADIUS_M = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Distancia en metros entre dos puntos (haversine). */
export function distanceMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isWithinPoolRadius(
  rider: Coordinates,
  centerLat: number,
  centerLng: number,
  radiusMeters: number,
  slackMeters = 50
): boolean {
  if (!Number.isFinite(centerLat) || !Number.isFinite(centerLng) || radiusMeters <= 0) {
    return true;
  }
  return (
    distanceMeters(rider, { latitude: centerLat, longitude: centerLng }) <=
    radiusMeters + slackMeters
  );
}

export function isNearCoordinates(
  rider: Coordinates,
  target: Coordinates | null | undefined,
  radiusMeters: number,
  slackMeters = 0
): boolean {
  if (!target) return false;
  return distanceMeters(rider, target) <= radiusMeters + slackMeters;
}
