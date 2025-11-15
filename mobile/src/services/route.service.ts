import { Coordinates } from './geocoding.service';

export interface RouteCoordinate {
  latitude: number;
  longitude: number;
}

export interface RouteResponse {
  coordinates: RouteCoordinate[];
  distance: number; // en metros
  duration: number; // en segundos
}

/**
 * Servicio para calcular rutas usando OSRM (Open Source Routing Machine)
 */
class RouteService {
  private readonly OSRM_BASE_URL = 'https://router.project-osrm.org';

  /**
   * Calcula la ruta entre dos puntos
   * @param origin Punto de origen {latitude, longitude}
   * @param destination Punto de destino {latitude, longitude}
   * @returns Ruta con coordenadas, distancia y duración
   */
  async calculateRoute(
    origin: Coordinates,
    destination: Coordinates
  ): Promise<RouteResponse> {
    try {
      // OSRM usa formato: longitude,latitude (no latitude,longitude)
      const url = `${this.OSRM_BASE_URL}/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}?overview=full&geometries=geojson`;

      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`Error en OSRM: ${response.status}`);
      }

      const data = await response.json();

      if (!data.routes || data.routes.length === 0) {
        throw new Error('No se encontró ruta');
      }

      const route = data.routes[0];
      
      // Convertir coordenadas [lng, lat] a {latitude, longitude}
      const coordinates: RouteCoordinate[] = route.geometry.coordinates.map((coord: number[]) => ({
        latitude: coord[1],
        longitude: coord[0],
      }));

      return {
        coordinates,
        distance: route.distance, // metros
        duration: route.duration, // segundos
      };
    } catch (error) {
      console.error('Error calculando ruta:', error);
      throw error;
    }
  }

  /**
   * Formatea la distancia en texto legible
   */
  formatDistance(meters: number): string {
    if (meters < 1000) {
      return `${Math.round(meters)} m`;
    }
    return `${(meters / 1000).toFixed(1)} km`;
  }

  /**
   * Formatea la duración en texto legible
   */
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

