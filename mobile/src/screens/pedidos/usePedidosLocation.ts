import { useEffect, useRef, useState } from 'react';
import { repartidorApi } from '../../services/repartidor.service';
import { locationService } from '../../services/location.service';
import type { RiderPosition } from '../../services/geocoding.service';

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

    const syncLocation = (coords: RiderPosition) => {
      if (!riderId) return;
      const now = Date.now();
      if (now - lastLocationSyncRef.current < 15000) return;
      lastLocationSyncRef.current = now;
      void repartidorApi
        .actualizarUbicacion(riderId, coords.latitude, coords.longitude)
        .catch((err) => console.warn('No se pudo sincronizar ubicación:', err));
    };

    const iniciarSeguimientoUbicacion = async () => {
      if (!mounted) return;
      try {
        const ubicacionInicial = await locationService.getCurrentLocation();
        if (mounted && ubicacionInicial) {
          setRepartidorLocation(ubicacionInicial);
          if (riderId) {
            void repartidorApi
              .actualizarUbicacion(riderId, ubicacionInicial.latitude, ubicacionInicial.longitude)
              .catch((err) => console.warn('No se pudo sincronizar ubicación inicial:', err));
          }
        }

        const subscription = (await locationService.watchPosition(
          (coords) => {
            if (!mounted) return;
            setRepartidorLocation(coords);
            syncLocation(coords);
          },
          { highFrequency: navigationActive },
        )) as LocationSubscription | null;
        if (mounted && subscription) activeSubscription = subscription;
      } catch (error) {
        console.error('Error iniciando seguimiento de ubicación:', error);
      }
    };

    void iniciarSeguimientoUbicacion();

    return () => {
      mounted = false;
      activeSubscription?.remove();
      activeSubscription = null;
    };
  }, [navigationActive, riderId]);

  return repartidorLocation;
}
