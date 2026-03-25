import * as Location from 'expo-location';
import { Coordinates } from './geocoding.service';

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
    onUpdate: (coords: Coordinates) => void
  ): Promise<{ remove: () => void } | null> {
    try {
      if (!(await ensureForegroundPermission())) return null;
      const sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 5000,
          distanceInterval: 10,
        },
        (loc) => {
          onUpdate({
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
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
