import { useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { repartidorApi } from '../../services/repartidor.service';
import { locationService } from '../../services/location.service';
import type { RiderPosition } from '../../services/geocoding.service';

/** En iOS, watchPosition ignora timeInterval; el heartbeat cubre Custom Location fija. */
const LOCATION_SYNC_INTERVAL_MS = 10_000;

type UsePedidosLocationOptions = {
  repartidorId: number | null | undefined;
  navigationActive: boolean;
};

type LocationSubscription = {
  remove: () => void;
};

export function usePedidosLocation({
  repartidorId,
  navigationActive,
}: UsePedidosLocationOptions) {
  const [repartidorLocation, setRepartidorLocation] = useState<RiderPosition | null>(null);
  const lastLocationSyncRef = useRef(0);
  const riderId = repartidorId ?? null;

  useEffect(() => {
    let mounted = true;
    let activeSubscription: LocationSubscription | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const pushToBackend = (coords: RiderPosition, force = false) => {
      if (!riderId) return;
      const now = Date.now();
      if (!force && now - lastLocationSyncRef.current < LOCATION_SYNC_INTERVAL_MS) return;
      lastLocationSyncRef.current = now;
      console.log(
        '[usePedidosLocation] sync',
        coords.latitude.toFixed(5),
        coords.longitude.toFixed(5),
      );
      void repartidorApi
        .actualizarUbicacion(riderId, coords.latitude, coords.longitude)
        .catch((err) => console.warn('No se pudo sincronizar ubicación:', err));
    };

    const applyCoords = (coords: RiderPosition, sync: boolean) => {
      setRepartidorLocation(coords);
      if (sync) pushToBackend(coords);
    };

    const heartbeatTick = async () => {
      if (!mounted || !riderId) return;
      try {
        const coords = await locationService.getCurrentLocation();
        if (!mounted || !coords) return;
        applyCoords(coords, false);
        pushToBackend(coords, true);
      } catch (err) {
        console.warn('Heartbeat de ubicación falló:', err);
      }
    };

    const startWatch = async () => {
      activeSubscription?.remove();
      activeSubscription = null;
      const subscription = (await locationService.watchPosition(
        (coords) => {
          if (!mounted) return;
          applyCoords(coords, true);
        },
        { highFrequency: navigationActive },
      )) as LocationSubscription | null;
      if (mounted && subscription) activeSubscription = subscription;
    };

    const iniciarSeguimientoUbicacion = async () => {
      if (!mounted) return;
      try {
        const ubicacionInicial = await locationService.getCurrentLocation();
        if (mounted && ubicacionInicial) {
          applyCoords(ubicacionInicial, true);
        }

        await startWatch();

        if (mounted && riderId) {
          heartbeat = setInterval(() => {
            void heartbeatTick();
          }, LOCATION_SYNC_INTERVAL_MS);
        }
      } catch (error) {
        console.error('Error iniciando seguimiento de ubicación:', error);
      }
    };

    const onAppState = (next: AppStateStatus) => {
      if (next !== 'active' || !mounted) return;
      // Tras cambiar Custom Location en el Simulator, forzar lectura + re-subscribe.
      void (async () => {
        await heartbeatTick();
        if (mounted) await startWatch();
      })();
    };

    void iniciarSeguimientoUbicacion();
    const appSub = AppState.addEventListener('change', onAppState);

    return () => {
      mounted = false;
      activeSubscription?.remove();
      activeSubscription = null;
      if (heartbeat) clearInterval(heartbeat);
      appSub.remove();
    };
  }, [navigationActive, riderId]);

  return repartidorLocation;
}
