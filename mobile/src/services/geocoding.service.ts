/**
 * Geocodificación: Geoapify (misma API que web), con respaldo Nominatim si no hay API key.
 * Caché en memoria + AsyncStorage para reducir llamadas entre sesiones.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getGeoapifyApiKey } from '../config/geoapify.config';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

/** Ubicación del repartidor con rumbo GPS opcional (navegación). */
export interface RiderPosition extends Coordinates {
  heading?: number;
  speed?: number;
}

const DISK_PREFIX = 'dp_geocode_v1:';
const DISK_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_DISK_ENTRIES = 100;

function normalizeAddressKey(address: string): string {
  return address.trim().replace(/\s+/g, ' ').toLowerCase();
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

  private async readDiskCache(key: string): Promise<Coordinates | null | undefined> {
    try {
      const raw = await AsyncStorage.getItem(DISK_PREFIX + key);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw) as { lat: number; lon: number; exp: number };
      if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
        await AsyncStorage.removeItem(DISK_PREFIX + key);
        return undefined;
      }
      if (!Number.isFinite(parsed.lat) || !Number.isFinite(parsed.lon)) return undefined;
      return { latitude: parsed.lat, longitude: parsed.lon };
    } catch {
      return undefined;
    }
  }

  private async writeDiskCache(key: string, value: Coordinates | null): Promise<void> {
    try {
      if (value === null) {
        await AsyncStorage.removeItem(DISK_PREFIX + key);
        return;
      }
      await AsyncStorage.setItem(
        DISK_PREFIX + key,
        JSON.stringify({ lat: value.latitude, lon: value.longitude, exp: Date.now() + DISK_TTL_MS }),
      );
      await this.trimDiskCache();
    } catch {
      /* almacenamiento lleno o no disponible */
    }
  }

  /** Evita crecimiento ilimitado de claves en AsyncStorage */
  private async trimDiskCache(): Promise<void> {
    try {
      const all = await AsyncStorage.getAllKeys();
      const keys = all.filter((k) => k.startsWith(DISK_PREFIX));
      if (keys.length <= MAX_DISK_ENTRIES) return;
      const meta = await Promise.all(
        keys.map(async (k) => {
          const raw = await AsyncStorage.getItem(k);
          let exp = 0;
          if (raw) {
            try {
              exp = JSON.parse(raw).exp ?? 0;
            } catch {
              exp = 0;
            }
          }
          return { key: k, exp };
        }),
      );
      meta.sort((a, b) => a.exp - b.exp);
      const toRemove = meta.slice(0, Math.max(0, keys.length - MAX_DISK_ENTRIES)).map((m) => m.key);
      if (toRemove.length > 0) await AsyncStorage.multiRemove(toRemove);
    } catch {
      /* ignore */
    }
  }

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
    const normalizedAddress = normalizeAddressKey(address);

    if (this.cache.has(normalizedAddress)) {
      return this.cache.get(normalizedAddress)!;
    }

    const fromDisk = await this.readDiskCache(normalizedAddress);
    if (fromDisk !== undefined) {
      this.cache.set(normalizedAddress, fromDisk);
      return fromDisk;
    }

    const coords = await this.geocode(address);
    this.cache.set(normalizedAddress, coords);
    void this.writeDiskCache(normalizedAddress, coords);

    return coords;
  }

  clearCache(): void {
    this.cache.clear();
  }
}

export const geocodingService = new GeocodingService();
