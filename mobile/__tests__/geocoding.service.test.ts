jest.mock('../src/config/geoapify.config', () => ({
  getGeoapifyApiKey: jest.fn(() => null),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getGeoapifyApiKey } from '../src/config/geoapify.config';
import { geocodingService } from '../src/services/geocoding.service';

global.fetch = jest.fn();

describe('geocoding.service', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    geocodingService.clearCache();
    await AsyncStorage.clear();
    (getGeoapifyApiKey as jest.Mock).mockReturnValue(null);
  });

  it('geocodeWithCache retorna null sin dirección', async () => {
    await expect(geocodingService.geocodeWithCache('')).resolves.toBeNull();
  });

  it('geocodeWithCache usa Nominatim y cache en memoria', async () => {
    (fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => [{ lat: '-34.6', lon: '-58.38' }],
    });
    const first = await geocodingService.geocodeWithCache('Av. Corrientes 1234, CABA');
    const second = await geocodingService.geocodeWithCache('Av. Corrientes 1234, CABA');
    expect(first).toEqual({ latitude: -34.6, longitude: -58.38 });
    expect(second).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('geocode retorna null cuando Nominatim no encuentra resultados', async () => {
    (fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => [] });
    await expect(geocodingService.geocode('dirección inexistente')).resolves.toBeNull();
  });

  it('geocode retorna null cuando Nominatim responde error HTTP', async () => {
    (fetch as jest.Mock).mockResolvedValue({ ok: false, status: 503 });
    await expect(geocodingService.geocode('CABA')).resolves.toBeNull();
  });

  it('geocode retorna null cuando fetch falla', async () => {
    (fetch as jest.Mock).mockRejectedValue(new Error('network down'));
    await expect(geocodingService.geocode('CABA')).resolves.toBeNull();
  });

  it('usa Geoapify cuando hay API key', async () => {
    (getGeoapifyApiKey as jest.Mock).mockReturnValue('geo-key');
    (fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [{ geometry: { coordinates: [-58.38, -34.6] } }],
      }),
    });
    const result = await geocodingService.geocode('Buenos Aires');
    expect(result).toEqual({ latitude: -34.6, longitude: -58.38 });
    expect(String((fetch as jest.Mock).mock.calls[0][0])).toContain('geoapify.com');
  });

  it('Geoapify retorna null sin features', async () => {
    (getGeoapifyApiKey as jest.Mock).mockReturnValue('key');
    (fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ features: [] }) });
    await expect(geocodingService.geocode('x')).resolves.toBeNull();
  });

  it('Geoapify retorna null en error HTTP', async () => {
    (getGeoapifyApiKey as jest.Mock).mockReturnValue('key');
    (fetch as jest.Mock).mockResolvedValue({ ok: false, status: 403 });
    await expect(geocodingService.geocode('x')).resolves.toBeNull();
  });

  it('Geoapify captura excepciones de red', async () => {
    (getGeoapifyApiKey as jest.Mock).mockReturnValue('key');
    (fetch as jest.Mock).mockRejectedValue(new Error('timeout'));
    await expect(geocodingService.geocode('x')).resolves.toBeNull();
  });

  it('lee cache de disco cuando no está en memoria', async () => {
    await AsyncStorage.setItem(
      'dp_geocode_v1:av. corrientes 1234',
      JSON.stringify({ lat: -34.5, lon: -58.4, exp: Date.now() + 86_400_000 }),
    );
    const result = await geocodingService.geocodeWithCache('Av. Corrientes 1234');
    expect(result).toEqual({ latitude: -34.5, longitude: -58.4 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('descarta cache de disco expirado y consulta API', async () => {
    await AsyncStorage.setItem(
      'dp_geocode_v1:test addr',
      JSON.stringify({ lat: 1, lon: 2, exp: Date.now() - 1000 }),
    );
    (fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => [{ lat: '-34.6', lon: '-58.38' }],
    });
    const result = await geocodingService.geocodeWithCache('test addr');
    expect(result).toEqual({ latitude: -34.6, longitude: -58.38 });
    expect(fetch).toHaveBeenCalled();
  });

  it('geocodeMultiple resuelve varias direcciones', async () => {
    (fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => [{ lat: '-34.6', lon: '-58.38' }],
    });
    const results = await geocodingService.geocodeMultiple(['a', 'b']);
    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({ latitude: -34.6, longitude: -58.38 });
  });

  it('persiste en disco y reutiliza sin llamar a la API', async () => {
    (fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => [{ lat: '-34.6', lon: '-58.38' }],
    });
    await geocodingService.geocodeWithCache('Persist Test Addr');
    geocodingService.clearCache();
    const fromDisk = await geocodingService.geocodeWithCache('Persist Test Addr');
    expect(fromDisk).toEqual({ latitude: -34.6, longitude: -58.38 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
