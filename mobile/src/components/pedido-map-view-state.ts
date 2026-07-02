import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import type { Region } from 'react-native-maps';
import { OrderStatus, type PedidoResponse } from '../types/pedido';
import { geocodingService, type Coordinates } from '../services/geocoding.service';
import { routeService, type RouteCoordinate } from '../services/route.service';
import { ubicacionApi } from '../services/api.service';
import { coordinatesFromStored } from '../utils/coordinates';

export type RouteInfo = {
  distance1?: string;
  duration1?: string;
  distance2?: string;
  duration2?: string;
  totalDistance?: string;
  totalDuration?: string;
};

type MapRouteState = {
  error: string | null;
  comercioCoords: Coordinates | null;
  destinoCoords: Coordinates | null;
  route1Coordinates: RouteCoordinate[];
  route2Coordinates: RouteCoordinate[];
  routeInfo: RouteInfo | null;
};

type MapRouteAction =
  | { type: 'reset_for_pedido' }
  | { type: 'set_routes'; route1: RouteCoordinate[]; route2: RouteCoordinate[]; info: RouteInfo | null }
  | { type: 'set_coords'; comercio: Coordinates; destino: Coordinates }
  | { type: 'set_error'; error: string | null }
  | { type: 'clear_error' };

const LATITUDE_DELTA = 0.02;
const REGION_PADDING = 1.4;
const MAX_CACHE_SIZE = 50;

const routeCache = new Map<string, {
  route1: RouteCoordinate[];
  route2: RouteCoordinate[];
  info: RouteInfo | null;
}>();

const initialMapRouteState: MapRouteState = {
  error: null,
  comercioCoords: null,
  destinoCoords: null,
  route1Coordinates: [],
  route2Coordinates: [],
  routeInfo: null,
};

function mapRouteReducer(state: MapRouteState, action: MapRouteAction): MapRouteState {
  switch (action.type) {
    case 'reset_for_pedido':
      return initialMapRouteState;
    case 'set_routes':
      return {
        ...state,
        route1Coordinates: action.route1,
        route2Coordinates: action.route2,
        routeInfo: action.info,
      };
    case 'set_coords':
      return { ...state, comercioCoords: action.comercio, destinoCoords: action.destino };
    case 'set_error':
      return { ...state, error: action.error };
    case 'clear_error':
      return { ...state, error: null };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}

const cleanCache = () => {
  if (routeCache.size > MAX_CACHE_SIZE) {
    const entriesToDelete = Math.floor(routeCache.size / 2);
    const keys = Array.from(routeCache.keys());
    for (let i = 0; i < entriesToDelete; i++) routeCache.delete(keys[i]);
  }
};

function regionFromPoints(points: Coordinates[], longitudeDelta: number): Region {
  if (points.length === 0) {
    return {
      latitude: -34.6037,
      longitude: -58.3816,
      latitudeDelta: LATITUDE_DELTA * 5,
      longitudeDelta: longitudeDelta * 5,
    };
  }

  const minLat = Math.min(...points.map((p) => p.latitude));
  const maxLat = Math.max(...points.map((p) => p.latitude));
  const minLng = Math.min(...points.map((p) => p.longitude));
  const maxLng = Math.max(...points.map((p) => p.longitude));

  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * REGION_PADDING, LATITUDE_DELTA),
    longitudeDelta: Math.max((maxLng - minLng) * REGION_PADDING, longitudeDelta),
  };
}

type UsePedidoMapRouteParams = {
  pedido: PedidoResponse;
  repartidorLocation?: Coordinates | null;
  longitudeDelta: number;
};

type UsePedidoMapRouteResult = {
  error: string | null;
  comercioCoords: Coordinates | null;
  destinoCoords: Coordinates | null;
  routeInfo: RouteInfo | null;
  validRoute1: RouteCoordinate[];
  validRoute2: RouteCoordinate[];
  mapRegion: Region;
};

export function usePedidoMapRoute({
  pedido,
  repartidorLocation,
  longitudeDelta,
}: UsePedidoMapRouteParams): UsePedidoMapRouteResult {
  const [state, dispatchMapRoute] = useReducer(mapRouteReducer, initialMapRouteState);
  const { error, comercioCoords, destinoCoords, route1Coordinates, route2Coordinates, routeInfo } =
    state;
  const loadingRef = useRef(false);
  const pedidoIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (pedidoIdRef.current !== pedido.id) {
      pedidoIdRef.current = pedido.id;
      loadingRef.current = false;
      dispatchMapRoute({ type: 'reset_for_pedido' });
    }
  }, [pedido.id]);

  const cargarMapaYRuta = useCallback(
    async (cacheKey: string | undefined, comercio: Coordinates, destino: Coordinates) => {
      const currentRepartidorCoords = repartidorLocation;
      let route1: RouteCoordinate[] = [];
      let route2: RouteCoordinate[] = [];
      let info: RouteInfo | null = null;

      if (pedido.status === OrderStatus.ASSIGNED && currentRepartidorCoords) {
        try {
          const route1Data = await routeService.calculateRoute(currentRepartidorCoords, comercio);
          const route2Data = await routeService.calculateRoute(comercio, destino);
          route1 = route1Data.coordinates;
          route2 = route2Data.coordinates;
          info = {
            distance1: routeService.formatDistance(route1Data.distance),
            duration1: routeService.formatDuration(route1Data.duration),
            distance2: routeService.formatDistance(route2Data.distance),
            duration2: routeService.formatDuration(route2Data.duration),
            totalDistance: routeService.formatDistance(route1Data.distance + route2Data.distance),
            totalDuration: routeService.formatDuration(route1Data.duration + route2Data.duration),
          };
        } catch {
          try {
            const route = await routeService.calculateRoute(comercio, destino);
            route1 = route.coordinates;
            info = {
              totalDistance: routeService.formatDistance(route.distance),
              totalDuration: routeService.formatDuration(route.duration),
            };
          } catch {
            // sin ruta
          }
        }
      } else if (pedido.status === OrderStatus.IN_TRAVEL && currentRepartidorCoords) {
        try {
          const route = await routeService.calculateRoute(currentRepartidorCoords, destino);
          route1 = route.coordinates;
          info = {
            totalDistance: routeService.formatDistance(route.distance),
            totalDuration: routeService.formatDuration(route.duration),
          };
        } catch {
          // sin ruta
        }
      } else {
        try {
          const route = await routeService.calculateRoute(comercio, destino);
          route1 = route.coordinates;
          info = {
            totalDistance: routeService.formatDistance(route.distance),
            totalDuration: routeService.formatDuration(route.duration),
          };
        } catch {
          // sin ruta
        }
      }

      if (cacheKey && route1.length > 0) {
        routeCache.set(cacheKey, { route1, route2, info });
        cleanCache();
      }

      const valid = (coords: RouteCoordinate[]) =>
        coords.filter(
          (c) =>
            typeof c.latitude === 'number' &&
            typeof c.longitude === 'number' &&
            !isNaN(c.latitude) &&
            !isNaN(c.longitude),
        );

      dispatchMapRoute({ type: 'set_routes', route1: valid(route1), route2: valid(route2), info });
    },
    [pedido.status, repartidorLocation],
  );

  useEffect(() => {
    let isMounted = true;
    let cancelled = false;

    const cargarTodo = async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (!isMounted || cancelled || loadingRef.current) return;
      loadingRef.current = true;
      try {
        dispatchMapRoute({ type: 'clear_error' });
        let comercio = coordinatesFromStored(pedido.business.latitude, pedido.business.longitude);
        let destino = coordinatesFromStored(pedido.destination_latitude, pedido.destination_longitude);
        let comercioPorGeocode = false;
        let destinoPorGeocode = false;

        if (!comercio && pedido.business.address?.trim()) {
          const g = await geocodingService.geocodeWithCache(pedido.business.address.trim());
          comercio = g;
          comercioPorGeocode = !!g;
        }
        if (!destino && pedido.destination_address?.trim()) {
          const g = await geocodingService.geocodeWithCache(pedido.destination_address.trim());
          destino = g;
          destinoPorGeocode = !!g;
        }
        if (!comercio || !destino) {
          dispatchMapRoute({
            type: 'set_error',
            error:
              'No hay coordenadas guardadas ni se pudo geocodificar el local o el destino (sin dirección o sin red). Revisá el pedido en el servidor o la clave Geoapify.',
          });
          loadingRef.current = false;
          return;
        }

        try {
          if (comercioPorGeocode) {
            await ubicacionApi.persistirComercioSiFaltaban(
              pedido.business.id,
              comercio.latitude,
              comercio.longitude,
            );
          }
          if (destinoPorGeocode) {
            await ubicacionApi.persistirDestinoPedidoSiFaltaban(
              pedido.id,
              destino.latitude,
              destino.longitude,
            );
          }
        } catch (persistErr) {
          console.warn('No se pudieron guardar coords en el servidor tras geocode:', persistErr);
        }

        dispatchMapRoute({ type: 'set_coords', comercio, destino });
        const cacheKey = `${pedido.id}-${pedido.status}-${repartidorLocation?.latitude}-${repartidorLocation?.longitude}`;
        if (routeCache.has(cacheKey)) {
          const cached = routeCache.get(cacheKey)!;
          if (isMounted && !cancelled) {
            dispatchMapRoute({
              type: 'set_routes',
              route1: cached.route1,
              route2: cached.route2,
              info: cached.info,
            });
          }
        } else {
          await cargarMapaYRuta(cacheKey, comercio, destino);
        }
      } catch {
        if (isMounted && !cancelled) dispatchMapRoute({ type: 'set_error', error: 'Error cargando el mapa' });
      } finally {
        loadingRef.current = false;
      }
    };

    void cargarTodo();
    return () => {
      cancelled = true;
      isMounted = false;
    };
  }, [
    pedido.id,
    pedido.status,
    pedido.business.latitude,
    pedido.business.longitude,
    pedido.destination_latitude,
    pedido.destination_longitude,
    pedido.business.address,
    pedido.destination_address,
    pedido.business.id,
    repartidorLocation?.latitude,
    repartidorLocation?.longitude,
    cargarMapaYRuta,
  ]);

  const mapRegion = useMemo(() => {
    if (!comercioCoords || !destinoCoords) return regionFromPoints([], longitudeDelta);
    if (pedido.status === OrderStatus.IN_TRAVEL && repartidorLocation) {
      return regionFromPoints([repartidorLocation, destinoCoords], longitudeDelta);
    }
    if (pedido.status === OrderStatus.ASSIGNED && repartidorLocation) {
      return regionFromPoints([repartidorLocation, comercioCoords], longitudeDelta);
    }
    return regionFromPoints([comercioCoords, destinoCoords], longitudeDelta);
  }, [comercioCoords, destinoCoords, pedido.status, repartidorLocation, longitudeDelta]);

  return {
    error,
    comercioCoords,
    destinoCoords,
    routeInfo,
    validRoute1: route1Coordinates,
    validRoute2: route2Coordinates,
    mapRegion,
  };
}
