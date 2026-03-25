import { Coordinates } from './geocoding.service';
import { getGeoapifyApiKey } from '../config/geoapify.config';

export interface RouteCoordinate {
  latitude: number;
  longitude: number;
}

export interface RouteResponse {
  coordinates: RouteCoordinate[];
  distance: number; // metros
  duration: number; // segundos
}

const OSRM_BASE_URL = 'https://router.project-osrm.org';

/** Misma lógica que web/MapView: Geoapify routing si hay API key. */
function parseGeoapifyRouteGeometry(coordinates: unknown): RouteCoordinate[] {
  if (!coordinates || !Array.isArray(coordinates) || coordinates.length === 0) {
    return [];
  }

  let routeCoords: [number, number][] = [];

  const first = coordinates[0];
  if (Array.isArray(first) && typeof first[0] === 'number') {
    routeCoords = (coordinates as [number, number][]).filter(
      (c) => Array.isArray(c) && c.length >= 2
    ) as [number, number][];
  } else if (Array.isArray(first) && Array.isArray((first as unknown[])[0])) {
    routeCoords = (coordinates as [number, number][][]).flat().filter(
      (c) => Array.isArray(c) && c.length >= 2
    ) as [number, number][];
  }

  return routeCoords.map(([lon, lat]) => ({ latitude: lat, longitude: lon }));
}

async function calculateRouteGeoapify(
  origin: Coordinates,
  destination: Coordinates,
  apiKey: string
): Promise<RouteResponse> {
  const waypoints = `${origin.latitude},${origin.longitude}|${destination.latitude},${destination.longitude}`;
  const url = `https://api.geoapify.com/v1/routing?waypoints=${waypoints}&mode=drive&apiKey=${encodeURIComponent(
    apiKey
  )}`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Error en Geoapify routing: ${response.status}`);
  }

  const data = await response.json();

  if (!data.features || data.features.length === 0) {
    throw new Error('No se encontró ruta (Geoapify)');
  }

  const feature = data.features[0];
  const rawCoords = feature.geometry?.coordinates;
  const coordinates = parseGeoapifyRouteGeometry(rawCoords);

  if (coordinates.length < 2) {
    throw new Error('Ruta sin coordenadas válidas (Geoapify)');
  }

  const props = feature.properties || {};
  const distance = typeof props.distance === 'number' ? props.distance : 0;
  const duration =
    typeof props.time === 'number'
      ? props.time
      : Math.max(1, Math.round(distance / 8.33));

  return {
    coordinates,
    distance,
    duration,
  };
}

async function calculateRouteOsrm(
  origin: Coordinates,
  destination: Coordinates
): Promise<RouteResponse> {
  const url = `${OSRM_BASE_URL}/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}?overview=full&geometries=geojson`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Error en OSRM: ${response.status}`);
  }

  const data = await response.json();

  if (!data.routes || data.routes.length === 0) {
    throw new Error('No se encontró ruta');
  }

  const route = data.routes[0];

  const coordinates: RouteCoordinate[] = route.geometry.coordinates.map(
    (coord: number[]) => ({
      latitude: coord[1],
      longitude: coord[0],
    })
  );

  return {
    coordinates,
    distance: route.distance,
    duration: route.duration,
  };
}

class RouteService {
  async calculateRoute(
    origin: Coordinates,
    destination: Coordinates
  ): Promise<RouteResponse> {
    const apiKey = getGeoapifyApiKey();
    try {
      if (apiKey) {
        return await calculateRouteGeoapify(origin, destination, apiKey);
      }
      return await calculateRouteOsrm(origin, destination);
    } catch (error) {
      console.error('Error calculando ruta:', error);
      throw error;
    }
  }

  formatDistance(meters: number): string {
    if (meters < 1000) {
      return `${Math.round(meters)} m`;
    }
    return `${(meters / 1000).toFixed(1)} km`;
  }

  formatDuration(seconds: number): string {
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) {
      return `${minutes} min`;
    }
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes}min`;
  }
}

export const routeService = new RouteService();
