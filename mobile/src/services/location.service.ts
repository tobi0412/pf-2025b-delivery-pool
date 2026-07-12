import * as Location from 'expo-location';
import { Coordinates, type RiderPosition } from './geocoding.service';

export type WatchPositionOptions = {
  /** Más frecuente durante navegación turn-by-turn */
  highFrequency?: boolean;
};

/** Lecturas más viejas que esto se consideran caché de CoreLocation / Simulator. */
const MAX_LOCATION_AGE_MS = 5_000;

async function ensureForegroundPermission(): Promise<boolean> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    console.warn('[locationService] Permiso de ubicación denegado');
    return false;
  }
  return true;
}

function toCoords(loc: Location.LocationObject): Coordinates {
  return {
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
  };
}

function locationAgeMs(loc: Location.LocationObject): number {
  return Math.max(0, Date.now() - loc.timestamp);
}

async function readPositionPreferFresh(): Promise<Location.LocationObject> {
  const first = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Highest,
  });
  if (locationAgeMs(first) <= MAX_LOCATION_AGE_MS) {
    return first;
  }
  // CoreLocation / Simulator a menudo devuelve la última fija al instante.
  return Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Highest,
  });
}

export const locationService = {
  async getCurrentLocation(): Promise<Coordinates | null> {
    try {
      if (!(await ensureForegroundPermission())) return null;
      const loc = await readPositionPreferFresh();
      return toCoords(loc);
    } catch (e) {
      console.error('[locationService] getCurrentLocation:', e);
      return null;
    }
  },

  /**
   * Seguimiento continuo. Devuelve un objeto con `remove()` como usa PedidosScreen.
   * distanceInterval: 0 — en iOS timeInterval se ignora; sin esto Custom Location
   * del Simulator no dispara updates si el salto no pasa el filtro.
   */
  async watchPosition(
    onUpdate: (coords: RiderPosition) => void,
    options?: WatchPositionOptions,
  ): Promise<{ remove: () => void } | null> {
    try {
      if (!(await ensureForegroundPermission())) return null;
      const high = options?.highFrequency === true;
      const sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Highest,
          timeInterval: high ? 1000 : 3000,
          distanceInterval: 0,
        },
        (loc) => {
          const heading = loc.coords.heading;
          const speed = loc.coords.speed;
          onUpdate({
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
            heading:
              heading != null && heading >= 0 && Number.isFinite(heading)
                ? heading
                : undefined,
            speed: speed != null && speed >= 0 ? speed : undefined,
          });
        }
      );
      return { remove: () => sub.remove() };
    } catch (e) {
      console.error('[locationService] watchPosition:', e);
      return null;
    }
  },
};
