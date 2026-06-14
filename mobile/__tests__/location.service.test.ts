import * as Location from 'expo-location';
import { locationService } from '../src/services/location.service';

describe('location.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('getCurrentLocation retorna coordenadas con permiso', async () => {
    (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
    (Location.getCurrentPositionAsync as jest.Mock).mockResolvedValue({
      coords: { latitude: -34.6, longitude: -58.38 },
    });
    await expect(locationService.getCurrentLocation()).resolves.toEqual({
      latitude: -34.6,
      longitude: -58.38,
    });
  });

  it('getCurrentLocation retorna null sin permiso', async () => {
    (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'denied' });
    await expect(locationService.getCurrentLocation()).resolves.toBeNull();
  });

  it('watchPosition emite updates y permite remove', async () => {
    const remove = jest.fn();
    (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
    (Location.watchPositionAsync as jest.Mock).mockImplementation(async (_opts, cb) => {
      cb({
        coords: {
          latitude: -34.61,
          longitude: -58.39,
          heading: 90,
          speed: 2,
        },
      });
      return { remove };
    });
    const onUpdate = jest.fn();
    const sub = await locationService.watchPosition(onUpdate, { highFrequency: true });
    expect(sub).not.toBeNull();
    expect(onUpdate).toHaveBeenCalledWith({
      latitude: -34.61,
      longitude: -58.39,
      heading: 90,
      speed: 2,
    });
    sub?.remove();
    expect(remove).toHaveBeenCalled();
  });
});
