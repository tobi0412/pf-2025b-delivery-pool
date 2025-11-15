/**
 * Servicio de Geocoding
 * Convierte direcciones de texto en coordenadas geográficas
 */

export interface Coordinates {
  latitude: number;
  longitude: number;
}

/**
 * Servicio de geocoding usando Nominatim (OpenStreetMap)
 * Es gratuito y no requiere API key
 */
class GeocodingService {
  private readonly NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
  
  /**
   * Convierte una dirección de texto en coordenadas
   * @param address Dirección completa
   * @returns Coordenadas {latitude, longitude} o null si no se encuentra
   */
  async geocode(address: string): Promise<Coordinates | null> {
    try {
      const params = new URLSearchParams({
        q: address,
        format: 'json',
        limit: '1',
        // Buenos Aires, Argentina como región por defecto
        countrycodes: 'ar',
      });

      const response = await fetch(`${this.NOMINATIM_URL}?${params}`, {
        headers: {
          'User-Agent': 'DeliveryPool-Mobile-App',
        },
      });

      if (!response.ok) {
        console.error('Error en geocoding:', response.status);
        return null;
      }

      const data = await response.json();
      
      if (data && data.length > 0) {
        return {
          latitude: parseFloat(data[0].lat),
          longitude: parseFloat(data[0].lon),
        };
      }

      console.warn('No se encontraron coordenadas para:', address);
      return null;
    } catch (error) {
      console.error('Error en geocoding:', error);
      return null;
    }
  }

  /**
   * Geocodifica múltiples direcciones en paralelo
   * @param addresses Array de direcciones
   * @returns Array de coordenadas (null si no se encuentra)
   */
  async geocodeMultiple(addresses: string[]): Promise<(Coordinates | null)[]> {
    const promises = addresses.map(addr => this.geocode(addr));
    return Promise.all(promises);
  }

  /**
   * Obtiene coordenadas con caché en memoria para evitar múltiples llamadas
   */
  private cache = new Map<string, Coordinates | null>();

  async geocodeWithCache(address: string): Promise<Coordinates | null> {
    // Normalizar la dirección para la cache
    const normalizedAddress = address.trim().toLowerCase();
    
    if (this.cache.has(normalizedAddress)) {
      return this.cache.get(normalizedAddress)!;
    }

    const coords = await this.geocode(address);
    this.cache.set(normalizedAddress, coords);
    
    return coords;
  }

  /**
   * Limpia la caché
   */
  clearCache(): void {
    this.cache.clear();
  }
}

export const geocodingService = new GeocodingService();

