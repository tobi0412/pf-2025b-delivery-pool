import { act, renderHook, waitFor } from '@testing-library/react-native';
import { usePedidosLocation } from '../src/screens/pedidos/usePedidosLocation';
import { locationService } from '../src/services/location.service';
import { repartidorApi } from '../src/services/repartidor.service';

jest.mock('../src/services/location.service', () => ({
  locationService: {
    getCurrentLocation: jest.fn(),
    watchPosition: jest.fn(),
  },
}));

jest.mock('../src/services/repartidor.service', () => ({
  repartidorApi: {
    actualizarUbicacion: jest.fn().mockResolvedValue(undefined),
  },
}));

describe('usePedidosLocation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    (locationService.getCurrentLocation as jest.Mock).mockResolvedValue({
      latitude: -34.6,
      longitude: -58.38,
    });
    // No watch callbacks — stationary iOS / Custom Location.
    (locationService.watchPosition as jest.Mock).mockResolvedValue({ remove: jest.fn() });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('re-sincroniza al backend con heartbeat aunque watch no emita movimiento', async () => {
    const { unmount } = renderHook(() =>
      usePedidosLocation({ repartidorId: 3, navigationActive: false }),
    );

    await waitFor(() => {
      expect(repartidorApi.actualizarUbicacion).toHaveBeenCalledWith(3, -34.6, -58.38);
    });
    expect(repartidorApi.actualizarUbicacion).toHaveBeenCalledTimes(1);

    (locationService.getCurrentLocation as jest.Mock).mockResolvedValue({
      latitude: -34.61,
      longitude: -58.39,
    });

    await act(async () => {
      jest.advanceTimersByTime(10000);
    });

    await waitFor(() => {
      expect(repartidorApi.actualizarUbicacion).toHaveBeenCalledWith(3, -34.61, -58.39);
    });
    expect(repartidorApi.actualizarUbicacion).toHaveBeenCalledTimes(2);

    unmount();
  });
});
