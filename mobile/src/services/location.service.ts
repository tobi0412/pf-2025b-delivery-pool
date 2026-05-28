import * as Location from 'expo-location';
import { Coordinates, type RiderPosition } from './geocoding.service';

export type WatchPositionOptions = {
  /** Más frecuente durante navegación turn-by-turn */
  highFrequency?: boolean;
};

async function ensureForegroundPermission(): Promise<boolean> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    console.warn('[locationService] Permiso de ubicación denegado');
    return false;
  }
  return true;
}

export const locationService = {
  async getCurrentLocation(): Promise<Coordinates | null> {
    try {
      if (!(await ensureForegroundPermission())) return null;
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return {
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      };
    } catch (e) {
      console.error('[locationService] getCurrentLocation:', e);
      return null;
    }
  },

  /**
   * Seguimiento continuo. Devuelve un objeto con `remove()` como usa PedidosScreen.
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
          accuracy: high ? Location.Accuracy.High : Location.Accuracy.Balanced,
          timeInterval: high ? 1500 : 5000,
          distanceInterval: high ? 4 : 10,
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
