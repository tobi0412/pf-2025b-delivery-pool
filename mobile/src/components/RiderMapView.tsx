import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { View, StyleSheet, Text, ActivityIndicator } from 'react-native';
import OpacityPressable from './OpacityPressable';
import MapView, { PROVIDER_DEFAULT, Region } from 'react-native-maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { PedidoResponse } from '../types/pedido';
import type { Coordinates, RiderPosition } from '../services/geocoding.service';
import { routeService, RouteCoordinate, type RouteResponse } from '../services/route.service';
import {
  buildRiderRoutePlan,
  resolveActiveOrderCoordinates,
  riderRoutePlanSignature,
  type ResolvedOrderCoords,
  type RiderRoutePlan,
  type RouteStop,
} from '../utils/rider-route-plan';
import {
  buildNavGuidance,
  maneuverIconName,
  resolveNavHeading,
} from '../utils/navigation-guidance';
import { riderUi } from '../theme/rider-ui';
import RiderMapMarkers from './RiderMapMarkers';

const MARKER_COLORS = {
  rider: '#8b5cf6',
  business: '#3b82f6',
  destination: '#10b981',
} as const;

const REGION_PADDING = 1.4;
const LATITUDE_DELTA = 0.02;
const ZOOM_ANIMATION_MS = 450;
const NAV_CAMERA_PITCH = 58;
const NAV_CAMERA_ALTITUDE = 420;
const NAV_CAMERA_DURATION_MS = 380;
const NAV_CAMERA_THROTTLE_MS = 700;
/** Espera tras salto de GPS (botonera) antes de recalcular rutas sin remontar el mapa. */
const LOCATION_ROUTE_DEBOUNCE_MS = 700;

export type RiderMapNavMode = 'overview' | 'navigating';

export type RiderNavInstruction = {
  instruction: string;
  distanceLabel: string;
  durationLabel: string;
  stepDistanceLabel: string;
  distanceToManeuverLabel: string;
  maneuverLine: string;
  thenLine: string | null;
  maneuverType?: string;
  maneuverModifier?: string;
};

function regionFromPoints(points: Coordinates[]): Region {
  if (points.length === 0) {
    return {
      latitude: -34.6037,
      longitude: -58.3816,
      latitudeDelta: 0.08,
      longitudeDelta: 0.08,
    };
  }
  const minLat = Math.min(...points.map((p) => p.latitude));
  const maxLat = Math.max(...points.map((p) => p.latitude));
  const minLng = Math.min(...points.map((p) => p.longitude));
  const maxLng = Math.max(...points.map((p) => p.longitude));
  const latDelta = Math.max((maxLat - minLat) * REGION_PADDING, LATITUDE_DELTA);
  const lngDelta = Math.max((maxLng - minLng) * REGION_PADDING, LATITUDE_DELTA);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: latDelta,
    longitudeDelta: lngDelta,
  };
}

function straightSegment(a: Coordinates, b: Coordinates): RouteCoordinate[] {
  return [
    { latitude: a.latitude, longitude: a.longitude },
    { latitude: b.latitude, longitude: b.longitude },
  ];
}

async function computeRouteSegments(
  orderedStops: RouteStop[],
  start: Coordinates | null,
): Promise<RouteCoordinate[][]> {
  const segments: RouteCoordinate[][] = [];
  let from: Coordinates | null = start;

  for (const stop of orderedStops) {
    const to = stop.coordinates;
    if (from) {
      try {
        const route = await routeService.calculateRoute(from, to);
        segments.push(
          route.coordinates.length >= 2 ? route.coordinates : straightSegment(from, to),
        );
      } catch {
        segments.push(straightSegment(from, to));
      }
    }
    from = to;
  }

  return segments;
}

async function computeFirstRouteSegment(
  from: Coordinates,
  to: Coordinates,
): Promise<RouteCoordinate[]> {
  try {
    const route = await routeService.calculateRoute(from, to);
    return route.coordinates.length >= 2 ? route.coordinates : straightSegment(from, to);
  } catch {
    return straightSegment(from, to);
  }
}

function publishNavInstruction(
  guidance: ReturnType<typeof buildNavGuidance>,
  leg: RouteResponse | null,
  onNav?: (info: RiderNavInstruction | null) => void,
) {
  if (!guidance || !leg) {
    onNav?.(null);
    return;
  }
  onNav?.({
    instruction: guidance.instruction,
    distanceLabel: routeService.formatDistance(leg.distance),
    durationLabel: routeService.formatDuration(leg.duration),
    stepDistanceLabel: routeService.formatDistance(guidance.distanceToManeuverM),
    distanceToManeuverLabel: guidance.distanceToManeuverLabel,
    maneuverLine: guidance.maneuverLine,
    thenLine: guidance.thenLine,
    maneuverType: guidance.maneuverType,
    maneuverModifier: guidance.maneuverModifier,
  });
}

type Props = {
  pedidosActivos: PedidoResponse[];
  repartidorLocation: RiderPosition | null;
  onPlanReady?: (plan: RiderRoutePlan) => void;
  navMode?: RiderMapNavMode;
  onNavInstruction?: (info: RiderNavInstruction | null) => void;
};

type OverlayProps = {
  loading: boolean;
  navLoading: boolean;
  navMode: RiderMapNavMode;
  navGuidance: ReturnType<typeof buildNavGuidance> | null;
  navLeg: RouteResponse | null;
  repartidorLocation: RiderPosition | null;
  applyNavCamera: (force?: boolean) => void;
  applyOverviewRegion: () => void;
};

function RiderMapOverlays({
  loading,
  navLoading,
  navMode,
  navGuidance,
  navLeg,
  repartidorLocation,
  applyNavCamera,
  applyOverviewRegion,
}: OverlayProps) {
  return (
    <>
      {(loading || navLoading) && (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color={riderUi.accent} />
        </View>
      )}

      {navMode === 'overview' ? (
        <View style={styles.legend} pointerEvents="none">
          <View style={styles.legendItem}>
            <MaterialCommunityIcons name="moped" size={14} color={MARKER_COLORS.rider} />
            <Text style={styles.legendLabel}>Vos</Text>
          </View>
          <View style={styles.legendItem}>
            <MaterialCommunityIcons name="store" size={14} color={MARKER_COLORS.business} />
            <Text style={styles.legendLabel}>Local</Text>
          </View>
          <View style={styles.legendItem}>
            <MaterialCommunityIcons name="home-map-marker" size={14} color={MARKER_COLORS.destination} />
            <Text style={styles.legendLabel}>Entrega</Text>
          </View>
          <Text style={styles.legendHint}>Vista general del recorrido</Text>
        </View>
      ) : null}

      {navMode === 'navigating' && navGuidance ? (
        <View style={styles.navBanner} pointerEvents="none">
          <View style={styles.navBannerLeft}>
            <View style={styles.navBannerIcon}>
              <MaterialCommunityIcons
                name={maneuverIconName(
                  navGuidance.maneuverType,
                  navGuidance.maneuverModifier,
                )}
                size={32}
                color="#fff"
              />
            </View>
            <Text style={styles.navDistanceHuge}>{navGuidance.distanceToManeuverLabel}</Text>
          </View>
          <View style={styles.navBannerText}>
            <Text style={styles.navManeuver} numberOfLines={2}>
              {navGuidance.maneuverLine}
            </Text>
            {navGuidance.thenLine ? (
              <Text style={styles.navThen} numberOfLines={1}>
                Luego · {navGuidance.thenLine}
              </Text>
            ) : null}
            <Text style={styles.navMeta}>
              {navLeg ? routeService.formatDuration(navLeg.duration) : ''} ·{' '}
              {navLeg ? routeService.formatDistance(navLeg.distance) : ''} hasta la parada
            </Text>
          </View>
        </View>
      ) : null}

      {navMode === 'navigating' ? (
        <OpacityPressable style={styles.recenterBtn} onPress={() => applyNavCamera(true)}>
          <MaterialCommunityIcons name="crosshairs-gps" size={22} color={riderUi.ink} />
        </OpacityPressable>
      ) : (
        <OpacityPressable style={styles.recenterBtn} onPress={applyOverviewRegion}>
          <MaterialCommunityIcons name="fit-to-screen-outline" size={22} color={riderUi.ink} />
        </OpacityPressable>
      )}

      {!repartidorLocation && !loading && (
        <View style={styles.gpsHint} pointerEvents="none">
          <Text style={styles.gpsHintText}>Activá el GPS para navegar con tu ubicación</Text>
        </View>
      )}
    </>
  );
}

/** Solo pedidos: recalcular rutas al cambiar órdenes, no en cada tick de GPS (evita crash AIRMap en simulador). */
function routeLoadKey(pedidos: PedidoResponse[]): string {
  return pedidos.map((p) => `${p.id}:${p.status}`).join(',');
}

type NavLegState = {
  navLeg: RouteResponse | null;
  navLoading: boolean;
};

type NavLegAction =
  | { type: 'clear' }
  | { type: 'loading' }
  | { type: 'loaded'; leg: RouteResponse }
  | { type: 'done' };

function navLegReducer(state: NavLegState, action: NavLegAction): NavLegState {
  switch (action.type) {
    case 'clear':
      return { navLeg: null, navLoading: false };
    case 'loading':
      return { ...state, navLoading: true };
    case 'loaded':
      return { navLeg: action.leg, navLoading: false };
    case 'done':
      return { ...state, navLoading: false };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}

function useRiderMapViewContent({
  pedidosActivos,
  repartidorLocation,
  onPlanReady,
  navMode = 'overview',
  onNavInstruction,
}: Props) {
  const mapRef = useRef<MapView>(null);
  const lastCameraAtRef = useRef(0);
  const onPlanReadyRef = useRef(onPlanReady);
  const onNavInstructionRef = useRef(onNavInstruction);
  onPlanReadyRef.current = onPlanReady;
  onNavInstructionRef.current = onNavInstruction;
  const lastPlanSigRef = useRef<string | null>(null);
  const resolvedRef = useRef<Map<number, ResolvedOrderCoords>>(new Map());
  const stopsOrderRef = useRef('');
  const hasDisplayedRoutesRef = useRef(false);
  const locationRef = useRef(repartidorLocation);
  locationRef.current = repartidorLocation;
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<RiderRoutePlan | null>(null);
  const [polylines, setPolylines] = useState<RouteCoordinate[][]>([]);
  const [mapSurfaceKey, setMapSurfaceKey] = useState(() => routeLoadKey(pedidosActivos));
  const [showMapChildren, setShowMapChildren] = useState(true);
  const [navState, dispatchNavLeg] = useReducer(navLegReducer, {
    navLeg: null,
    navLoading: false,
  });
  const { navLeg, navLoading } = navState;

  const loadKey = useMemo(() => routeLoadKey(pedidosActivos), [pedidosActivos]);

  // Al cambiar pedidos (recogí/entregado), desmontar hijos del mapa antes de remontar (crash AIRMap en simulador).
  useEffect(() => {
    setShowMapChildren(false);
    const t = setTimeout(() => {
      setMapSurfaceKey(loadKey);
      setShowMapChildren(true);
    }, 150);
    return () => clearTimeout(t);
  }, [loadKey]);

  const siguiente = plan?.siguienteParada ?? null;
  const siguienteLat = siguiente?.coordinates.latitude ?? null;
  const siguienteLng = siguiente?.coordinates.longitude ?? null;
  const riderLat = repartidorLocation?.latitude ?? null;
  const riderLng = repartidorLocation?.longitude ?? null;
  const riderHeading = repartidorLocation?.heading ?? null;
  const riderSpeed = repartidorLocation?.speed ?? null;
  const planStopKey = plan?.siguienteParada?.key ?? null;

  const locationTickKey = useMemo(() => {
    if (!repartidorLocation) return '';
    return `${repartidorLocation.latitude.toFixed(4)},${repartidorLocation.longitude.toFixed(4)}`;
  }, [repartidorLocation]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!hasDisplayedRoutesRef.current) setLoading(true);
      try {
        const resolved = await resolveActiveOrderCoordinates(pedidosActivos);
        if (cancelled) return;
        resolvedRef.current = resolved;
        const loc = locationRef.current;
        const built = buildRiderRoutePlan(pedidosActivos, resolved, loc);
        const sig = riderRoutePlanSignature(built);
        stopsOrderRef.current = built.orderedStops.map((s) => s.key).join(',');
        // Siempre actualizar el plan: la firma solo evita notificar al padre en loop.
        setPlan(built);
        if (lastPlanSigRef.current !== sig) {
          lastPlanSigRef.current = sig;
          onPlanReadyRef.current?.(built);
        }

        const segments = await computeRouteSegments(built.orderedStops, loc);

        if (!cancelled) {
          setPolylines(segments);
          hasDisplayedRoutesRef.current =
            segments.length > 0 || built.orderedStops.length === 0;
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    const debounce = setTimeout(() => {
      void load();
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(debounce);
    };
  // Solo recalcular cuando cambian id/estado de pedidos, no en cada refresh con la misma lista.
  }, [loadKey]);

  // GPS / botonera: recalcular rutas con debounce sin remontar marcadores (estable en simulador).
  useEffect(() => {
    if (navMode !== 'overview' || loading || !locationTickKey) return;
    if (resolvedRef.current.size === 0 || !repartidorLocation) return;

    let cancelled = false;
    const debounce = setTimeout(() => {
      void (async () => {
        const loc = repartidorLocation;
        const built = buildRiderRoutePlan(pedidosActivos, resolvedRef.current, loc);
        const stopsSig = built.orderedStops.map((s) => s.key).join(',');
        const planSig = riderRoutePlanSignature(built);
        const orderChanged = stopsOrderRef.current !== stopsSig;

        if (cancelled) return;
        setPlan(built);
        if (lastPlanSigRef.current !== planSig) {
          lastPlanSigRef.current = planSig;
          onPlanReadyRef.current?.(built);
        }

        if (orderChanged || built.orderedStops.length === 0) {
          stopsOrderRef.current = stopsSig;
          const segments = await computeRouteSegments(built.orderedStops, loc);
          if (!cancelled) setPolylines(segments);
          return;
        }

        const firstStop = built.orderedStops[0];
        if (!firstStop) return;
        const seg0 = await computeFirstRouteSegment(loc, firstStop.coordinates);
        if (cancelled) return;
        setPolylines((prev) => (prev.length === 0 ? [seg0] : [seg0, ...prev.slice(1)]));
      })();
    }, LOCATION_ROUTE_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(debounce);
    };
  }, [locationTickKey, navMode, loading, pedidosActivos, repartidorLocation]);

  useEffect(() => {
    if (navMode !== 'navigating' || !siguiente || !repartidorLocation) {
      dispatchNavLeg({ type: 'clear' });
      onNavInstructionRef.current?.(null);
      return;
    }

    let cancelled = false;
    dispatchNavLeg({ type: 'loading' });
    void routeService
      .calculateRoute(repartidorLocation, siguiente.coordinates)
      .then((route) => {
        if (cancelled) return;
        dispatchNavLeg({ type: 'loaded', leg: route });
        const guidance = buildNavGuidance(route.steps ?? [], repartidorLocation);
        publishNavInstruction(guidance, route, onNavInstructionRef.current);
      })
      .catch(() => {
        if (!cancelled) onNavInstructionRef.current?.(null);
      })
      .finally(() => {
        if (!cancelled) dispatchNavLeg({ type: 'done' });
      });

    return () => {
      cancelled = true;
    };
  }, [
    navMode,
    siguiente,
    siguienteLat,
    siguienteLng,
    repartidorLocation,
    riderLat,
    riderLng,
    riderHeading,
    riderSpeed,
  ]);

  useEffect(() => {
    if (navMode !== 'navigating' || !navLeg?.steps || !repartidorLocation) return;
    const guidance = buildNavGuidance(navLeg.steps, repartidorLocation);
    publishNavInstruction(guidance, navLeg, onNavInstructionRef.current);
  }, [
    navMode,
    navLeg,
    repartidorLocation,
    riderLat,
    riderLng,
    riderHeading,
    riderSpeed,
  ]);

  const pickupGroups = useMemo(() => {
    const map = new Map<number, { coords: Coordinates; count: number; name: string }>();
    if (!plan) return map;
    for (const stop of plan.orderedStops) {
      if (stop.kind === 'pickup') {
        map.set(stop.businessId, {
          coords: stop.coordinates,
          count: stop.orderIds.length,
          name: stop.businessName,
        });
      }
    }
    return map;
  }, [plan]);

  const deliveryStops = useMemo(() => {
    if (!plan) return [];
    return plan.orderedStops.filter((s) => s.kind === 'delivery');
  }, [plan]);

  const mapRegion = useMemo(() => {
    const points: Coordinates[] = [];
    if (repartidorLocation) points.push(repartidorLocation);
    for (const stop of plan?.orderedStops ?? []) {
      points.push(stop.coordinates);
    }
    return regionFromPoints(points);
  }, [plan, repartidorLocation]);

  const applyOverviewRegion = useCallback(() => {
    mapRef.current?.animateToRegion(mapRegion, ZOOM_ANIMATION_MS);
  }, [mapRegion]);

  const navPolylineCoords = navLeg?.coordinates ?? null;

  const applyNavCamera = useCallback(
    (force = false) => {
      if (!repartidorLocation || !siguiente) return;
      const now = Date.now();
      if (!force && now - lastCameraAtRef.current < NAV_CAMERA_THROTTLE_MS) return;
      lastCameraAtRef.current = now;

      const heading = resolveNavHeading(
        repartidorLocation,
        siguiente.coordinates,
        navPolylineCoords,
        repartidorLocation.heading,
        repartidorLocation.speed,
      );

      mapRef.current?.animateCamera(
        {
          center: {
            latitude: repartidorLocation.latitude,
            longitude: repartidorLocation.longitude,
          },
          pitch: NAV_CAMERA_PITCH,
          heading,
          altitude: NAV_CAMERA_ALTITUDE,
          zoom: 17,
        },
        { duration: NAV_CAMERA_DURATION_MS },
      );
    },
    [repartidorLocation, siguiente, navPolylineCoords],
  );

  useEffect(() => {
    if (navMode === 'navigating') {
      lastCameraAtRef.current = 0;
      applyNavCamera(true);
    } else {
      applyOverviewRegion();
    }
  }, [navMode, applyNavCamera, applyOverviewRegion, planStopKey, siguienteLat, siguienteLng]);

  useEffect(() => {
    if (navMode !== 'navigating' || !repartidorLocation) return;
    applyNavCamera(false);
  }, [
    navMode,
    repartidorLocation,
    riderLat,
    riderLng,
    riderHeading,
    riderSpeed,
    applyNavCamera,
  ]);

  const handleMapReady = useCallback(() => {
    if (navMode === 'navigating') applyNavCamera();
    else applyOverviewRegion();
  }, [navMode, applyNavCamera, applyOverviewRegion]);

  const navGuidance = useMemo(() => {
    if (navMode !== 'navigating' || !navLeg?.steps) return null;
    return buildNavGuidance(navLeg.steps, repartidorLocation);
  }, [navMode, navLeg?.steps, repartidorLocation]);

  const validPolylines = useMemo(() => {
    const result: RouteCoordinate[][] = [];
    for (const coords of polylines) {
      const valid = coords.filter(
        (c) =>
          typeof c.latitude === 'number' &&
          typeof c.longitude === 'number' &&
          !isNaN(c.latitude) &&
          !isNaN(c.longitude),
      );
      if (valid.length >= 2) result.push(valid);
    }
    return result;
  }, [polylines]);

  const navPolyline =
    navLeg && navLeg.coordinates.length >= 2 ? navLeg.coordinates : null;

  return (
    <View style={styles.container}>
      <MapView
        key={mapSurfaceKey}
        ref={mapRef}
        provider={PROVIDER_DEFAULT}
        style={styles.map}
        initialRegion={mapRegion}
        onMapReady={handleMapReady}
        showsUserLocation={navMode === 'navigating'}
        showsMyLocationButton={false}
        followsUserLocation={false}
        rotateEnabled={navMode !== 'navigating'}
        pitchEnabled={navMode === 'navigating'}
      >
        {showMapChildren && plan ? (
          <RiderMapMarkers
            navMode={navMode}
            repartidorLocation={repartidorLocation}
            pickupGroups={pickupGroups}
            deliveryStops={deliveryStops}
            nextStopKey={plan.siguienteParada?.key ?? null}
            nextPickupBusinessId={
              plan.siguienteParada?.kind === 'pickup' ? plan.siguienteParada.businessId : null
            }
            tracksMarkerViews={false}
            validPolylines={validPolylines}
            navPolyline={navPolyline}
          />
        ) : null}
      </MapView>
      <RiderMapOverlays
        loading={loading}
        navLoading={navLoading}
        navMode={navMode}
        navGuidance={navGuidance}
        navLeg={navLeg}
        repartidorLocation={repartidorLocation}
        applyNavCamera={applyNavCamera}
        applyOverviewRegion={applyOverviewRegion}
      />
    </View>
  );
}

export default function RiderMapView(props: Props) {
  return useRiderMapViewContent(props);
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#e2e8f0' },
  map: { ...StyleSheet.absoluteFillObject },
  loadingOverlay: {
    position: 'absolute',
    top: 52,
    right: 12,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 10,
    padding: 8,
    ...riderUi.shadow,
  },
  legend: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 56,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 12,
    padding: 10,
    ...riderUi.shadow,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendLabel: { fontSize: 11, fontWeight: '600', color: riderUi.ink },
  legendHint: {
    width: '100%',
    fontSize: 11,
    color: riderUi.inkMuted,
    fontWeight: '500',
    marginTop: 2,
  },
  navBanner: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 14,
    backgroundColor: riderUi.sidebar,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 14,
    ...riderUi.shadow,
  },
  navBannerLeft: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 72,
  },
  navBannerIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: riderUi.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  navDistanceHuge: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  navBannerText: { flex: 1, justifyContent: 'center' },
  navManeuver: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 24,
  },
  navThen: {
    color: riderUi.sidebarMuted,
    fontSize: 13,
    marginTop: 4,
    fontWeight: '600',
  },
  navMeta: { color: riderUi.sidebarMuted, fontSize: 12, marginTop: 6, fontWeight: '500' },
  recenterBtn: {
    position: 'absolute',
    top: 118,
    right: 10,
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    ...riderUi.shadow,
  },
  gpsHint: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(255,255,255,0.96)',
    padding: 10,
    borderRadius: 10,
    ...riderUi.shadow,
  },
  gpsHintText: { fontSize: 12, color: riderUi.inkMuted, textAlign: 'center', fontWeight: '500' },
});
