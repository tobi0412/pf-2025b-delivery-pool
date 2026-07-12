import * as Location from 'expo-location';
import { locationService } from '../src/services/location.service';

describe('location.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('getCurrentLocation pide Highest y descarta lecturas viejas', async () => {
    (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
    (Location.getCurrentPositionAsync as jest.Mock)
      .mockResolvedValueOnce({
        coords: { latitude: 37.78, longitude: -122.4 },
        timestamp: Date.now() - 60_000,
      })
      .mockResolvedValueOnce({
        coords: { latitude: -34.6, longitude: -58.38 },
        timestamp: Date.now(),
      });

    await expect(locationService.getCurrentLocation()).resolves.toEqual({
      latitude: -34.6,
      longitude: -58.38,
    });
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith({
      accuracy: Location.Accuracy.Highest,
    });
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(2);
  });

  it('getCurrentLocation retorna null sin permiso', async () => {
    (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'denied' });
    await expect(locationService.getCurrentLocation()).resolves.toBeNull();
  });

  it('watchPosition usa distanceInterval 0 para no filtrar saltos del simulator', async () => {
    const remove = jest.fn();
    (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
    (Location.watchPositionAsync as jest.Mock).mockImplementation(async (opts, cb) => {
      expect(opts.distanceInterval).toBe(0);
      expect(opts.accuracy).toBe(Location.Accuracy.Highest);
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
