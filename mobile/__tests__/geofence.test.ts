import { distanceMeters, isWithinPoolRadius } from '../src/utils/geofence';

describe('geofence', () => {
  it('distanceMeters calcula distancia entre dos puntos', () => {
    const a = { latitude: -34.6037, longitude: -58.3816 };
    const b = { latitude: -34.6158, longitude: -58.4333 };
    const d = distanceMeters(a, b);
    expect(d).toBeGreaterThan(4000);
    expect(d).toBeLessThan(6000);
  });

  it('distanceMeters es cero para el mismo punto', () => {
    const p = { latitude: -34.6, longitude: -58.38 };
    expect(distanceMeters(p, p)).toBe(0);
  });

  it('isWithinPoolRadius retorna true si radio inválido', () => {
    const rider = { latitude: -34.6, longitude: -58.38 };
    expect(isWithinPoolRadius(rider, NaN, -58.38, 500)).toBe(true);
    expect(isWithinPoolRadius(rider, -34.6, -58.38, 0)).toBe(true);
  });

  it('isWithinPoolRadius respeta radio con slack', () => {
    const rider = { latitude: -34.6, longitude: -58.38 };
    const centerLat = -34.6001;
    const centerLng = -58.3801;
    expect(isWithinPoolRadius(rider, centerLat, centerLng, 100)).toBe(true);
    expect(isWithinPoolRadius(rider, centerLat, centerLng, 1, 0)).toBe(false);
  });
});
