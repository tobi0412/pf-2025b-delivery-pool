/**
 * Geocodificación: Geoapify (misma API que web), con respaldo Nominatim si no hay API key.
 */

import { getGeoapifyApiKey } from '../config/geoapify.config';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

async function geocodeNominatim(address: string): Promise<Coordinates | null> {
  try {
    const params = new URLSearchParams({
      q: address,
      format: 'json',
      limit: '1',
      countrycodes: 'ar',
    });

    const response = await fetch(`${NOMINATIM_URL}?${params}`, {
      headers: {
        'User-Agent': 'DeliveryPool-Mobile-App',
      },
    });

    if (!response.ok) {
      console.error('Error en geocoding (Nominatim):', response.status);
      return null;
    }

    const data = await response.json();

    if (data && data.length > 0) {
      return {
        latitude: parseFloat(data[0].lat),
        longitude: parseFloat(data[0].lon),
      };
    }

    console.warn('No se encontraron coordenadas (Nominatim) para:', address);
    return null;
  } catch (error) {
    console.error('Error en geocoding (Nominatim):', error);
    return null;
  }
}

/** Igual que en web: GET /v1/geocode/search */
async function geocodeGeoapify(address: string, apiKey: string): Promise<Coordinates | null> {
  try {
    const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(
      address
    )}&apiKey=${encodeURIComponent(apiKey)}&limit=1`;

    const response = await fetch(url);

    if (!response.ok) {
      console.error('Error en geocoding (Geoapify):', response.status);
      return null;
    }

    const data = await response.json();

    if (data.features && data.features.length > 0) {
      const [lon, lat] = data.features[0].geometry.coordinates;
      return { latitude: lat, longitude: lon };
    }

    console.warn('No se encontraron coordenadas (Geoapify) para:', address);
    return null;
  } catch (error) {
    console.error('Error en geocoding (Geoapify):', error);
    return null;
  }
}

class GeocodingService {
  private cache = new Map<string, Coordinates | null>();

  async geocode(address: string): Promise<Coordinates | null> {
    const apiKey = getGeoapifyApiKey();
    if (apiKey) {
      return geocodeGeoapify(address, apiKey);
    }
    return geocodeNominatim(address);
  }

  async geocodeMultiple(addresses: string[]): Promise<(Coordinates | null)[]> {
    const promises = addresses.map((addr) => this.geocode(addr));
    return Promise.all(promises);
  }

  async geocodeWithCache(address: string): Promise<Coordinates | null> {
    const normalizedAddress = address.trim().toLowerCase();

    if (this.cache.has(normalizedAddress)) {
      return this.cache.get(normalizedAddress)!;
    }

    const coords = await this.geocode(address);
    this.cache.set(normalizedAddress, coords);

    return coords;
  }

  clearCache(): void {
    this.cache.clear();
  }
}

export const geocodingService = new GeocodingService();
