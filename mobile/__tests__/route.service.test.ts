jest.mock('../src/config/geoapify.config', () => ({
  getGeoapifyApiKey: jest.fn(() => null),
}));

global.fetch = jest.fn();

import { getGeoapifyApiKey } from '../src/config/geoapify.config';
import { routeService } from '../src/services/route.service';

const origin = { latitude: -34.6, longitude: -58.38 };
const destination = { latitude: -34.61, longitude: -58.39 };

describe('route.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getGeoapifyApiKey as jest.Mock).mockReturnValue(null);
  });

  it('calculateRoute usa OSRM sin Geoapify', async () => {
    (fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({
        routes: [
          {
            geometry: {
              coordinates: [
                [-58.38, -34.6],
                [-58.39, -34.61],
              ],
            },
            distance: 1200,
            duration: 300,
            legs: [{ steps: [] }],
          },
        ],
      }),
    });
    const route = await routeService.calculateRoute(origin, destination);
    expect(route.coordinates.length).toBeGreaterThan(0);
    expect(routeService.formatDistance(500)).toBe('500 m');
    expect(routeService.formatDuration(3600)).toMatch(/1h/);
  });

  it('OSRM parsea steps con maniobras e instrucciones', async () => {
    (fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({
        routes: [
          {
            geometry: { coordinates: [[-58.38, -34.6], [-58.39, -34.61]] },
            distance: 800,
            duration: 120,
            legs: [
              {
                steps: [
                  {
                    distance: 100,
                    duration: 20,
                    name: 'Callao',
                    maneuver: {
                      type: 'turn',
                      modifier: 'right',
                      location: [-58.385, -34.605],
                    },
                  },
                ],
              },
            ],
          },
        ],
      }),
    });
    const route = await routeService.calculateRoute(origin, destination);
    expect(route.steps?.length).toBeGreaterThan(0);
    expect(route.steps?.[0].streetName).toBe('Callao');
    expect(route.steps?.[0].location).toEqual({ latitude: -34.605, longitude: -58.385 });
  });

  it('OSRM lanza error cuando no hay rutas', async () => {
    (fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ routes: [] }),
    });
    await expect(routeService.calculateRoute(origin, destination)).rejects.toThrow(
      'No se encontró ruta',
    );
  });

  it('OSRM lanza error HTTP', async () => {
    (fetch as jest.Mock).mockResolvedValue({ ok: false, status: 502 });
    await expect(routeService.calculateRoute(origin, destination)).rejects.toThrow('Error en OSRM');
  });

  it('calculateRoute usa Geoapify con API key', async () => {
    (getGeoapifyApiKey as jest.Mock).mockReturnValue('geo-key');
    (fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [
          {
            geometry: {
              coordinates: [
                [-58.38, -34.6],
                [-58.39, -34.61],
              ],
            },
            properties: { distance: 1500, time: 180 },
          },
        ],
      }),
    });
    const route = await routeService.calculateRoute(origin, destination);
    expect(route.distance).toBe(1500);
    expect(route.duration).toBe(180);
    expect(String((fetch as jest.Mock).mock.calls[0][0])).toContain('geoapify.com');
  });

  it('Geoapify soporta coordenadas anidadas', async () => {
    (getGeoapifyApiKey as jest.Mock).mockReturnValue('key');
    (fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [
          {
            geometry: {
              coordinates: [
                [
                  [-58.38, -34.6],
                  [-58.39, -34.61],
                ],
              ],
            },
            properties: { distance: 900 },
          },
        ],
      }),
    });
    const route = await routeService.calculateRoute(origin, destination);
    expect(route.coordinates.length).toBe(2);
    expect(route.duration).toBeGreaterThan(0);
  });

  it('Geoapify lanza si no hay features', async () => {
    (getGeoapifyApiKey as jest.Mock).mockReturnValue('key');
    (fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ features: [] }) });
    await expect(routeService.calculateRoute(origin, destination)).rejects.toThrow(
      'No se encontró ruta (Geoapify)',
    );
  });

  it('Geoapify lanza error HTTP', async () => {
    (getGeoapifyApiKey as jest.Mock).mockReturnValue('key');
    (fetch as jest.Mock).mockResolvedValue({ ok: false, status: 429 });
    await expect(routeService.calculateRoute(origin, destination)).rejects.toThrow(
      'Error en Geoapify routing',
    );
  });

  it('formatDistance y formatDuration formatean valores grandes', () => {
    expect(routeService.formatDistance(2500)).toBe('2.5 km');
    expect(routeService.formatDuration(90)).toBe('2 min');
    expect(routeService.formatDuration(7200)).toBe('2h 0min');
  });
});
