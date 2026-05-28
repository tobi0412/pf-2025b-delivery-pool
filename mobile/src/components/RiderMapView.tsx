import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Text, ActivityIndicator, TouchableOpacity } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT, Region } from 'react-native-maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { PedidoResponse } from '../types/pedido';
import type { Coordinates, RiderPosition } from '../services/geocoding.service';
import { routeService, RouteCoordinate, type RouteResponse } from '../services/route.service';
import {
  buildRiderRoutePlan,
  resolveActiveOrderCoordinates,
  riderRoutePlanSignature,
  type RiderRoutePlan,
  type RouteStop,
} from '../utils/rider-route-plan';
import {
  buildNavGuidance,
  maneuverIconName,
  resolveNavHeading,
} from '../utils/navigation-guidance';
import { riderUi } from '../theme/rider-ui';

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

function MapPointMarker({
  glyph,
  color,
  highlight,
  badge,
}: {
  glyph: string;
  color: string;
  highlight?: boolean;
  badge?: string;
}) {
  return (
    <View
      style={[
        markerStyles.wrap,
        { borderColor: color },
        highlight && markerStyles.wrapHighlight,
      ]}
      collapsable={false}
    >
      <Text style={markerStyles.glyph}>{glyph}</Text>
      {badge ? (
        <View style={markerStyles.badge}>
          <Text style={markerStyles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </View>
  );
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

function routeLoadKey(
  pedidos: PedidoResponse[],
  location: RiderPosition | null,
): string {
  const orders = pedidos.map((p) => `${p.id}:${p.status}`).join(',');
  const loc = location
    ? `${location.latitude.toFixed(5)},${location.longitude.toFixed(5)}`
    : 'none';
  return `${orders}@${loc}`;
}

export default function RiderMapView({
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
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<RiderRoutePlan | null>(null);
  const [polylines, setPolylines] = useState<RouteCoordinate[][]>([]);
  const [navLeg, setNavLeg] = useState<RouteResponse | null>(null);
  const [navLoading, setNavLoading] = useState(false);
  const [tracksMarkerViews, setTracksMarkerViews] = useState(true);

  const loadKey = useMemo(
    () => routeLoadKey(pedidosActivos, repartidorLocation),
    [pedidosActivos, repartidorLocation],
  );

  const siguiente = plan?.siguienteParada ?? null;

  useEffect(() => {
    const t = setTimeout(() => setTracksMarkerViews(false), 2500);
    return () => clearTimeout(t);
  }, [pedidosActivos, repartidorLocation, plan?.siguienteParada?.key, navMode]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const resolved = await resolveActiveOrderCoordinates(pedidosActivos);
        if (cancelled) return;
        const built = buildRiderRoutePlan(pedidosActivos, resolved, repartidorLocation);
        const sig = riderRoutePlanSignature(built);
        if (lastPlanSigRef.current !== sig) {
          lastPlanSigRef.current = sig;
          setPlan(built);
          onPlanReadyRef.current?.(built);
        }

        const segments: RouteCoordinate[][] = [];
        let from: Coordinates | null = repartidorLocation;

        for (const stop of built.orderedStops) {
          const to = stop.coordinates;
          if (from) {
            try {
              const route = await routeService.calculateRoute(from, to);
              if (route.coordinates.length >= 2) {
                segments.push(route.coordinates);
              } else {
                segments.push(straightSegment(from, to));
              }
            } catch {
              segments.push(straightSegment(from, to));
            }
          }
          from = to;
        }

        if (!cancelled) setPolylines(segments);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [loadKey, pedidosActivos, repartidorLocation]);

  useEffect(() => {
    if (navMode !== 'navigating' || !siguiente || !repartidorLocation) {
      setNavLeg(null);
      onNavInstructionRef.current?.(null);
      return;
    }

    let cancelled = false;
    setNavLoading(true);
    void routeService
      .calculateRoute(repartidorLocation, siguiente.coordinates)
      .then((route) => {
        if (cancelled) return;
        setNavLeg(route);
        const guidance = buildNavGuidance(route.steps ?? [], repartidorLocation);
        publishNavInstruction(guidance, route, onNavInstructionRef.current);
      })
      .catch(() => {
        if (!cancelled) onNavInstructionRef.current?.(null);
      })
      .finally(() => {
        if (!cancelled) setNavLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [navMode, siguiente?.key, repartidorLocation?.latitude, repartidorLocation?.longitude]);

  useEffect(() => {
    if (navMode !== 'navigating' || !navLeg?.steps || !repartidorLocation) return;
    const guidance = buildNavGuidance(navLeg.steps, repartidorLocation);
    publishNavInstruction(guidance, navLeg, onNavInstructionRef.current);
  }, [
    navMode,
    navLeg,
    repartidorLocation?.latitude,
    repartidorLocation?.longitude,
    repartidorLocation?.heading,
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
  }, [navMode, applyNavCamera, applyOverviewRegion, plan?.siguienteParada?.key]);

  useEffect(() => {
    if (navMode !== 'navigating' || !repartidorLocation) return;
    applyNavCamera(false);
  }, [
    navMode,
    repartidorLocation?.latitude,
    repartidorLocation?.longitude,
    repartidorLocation?.heading,
    applyNavCamera,
  ]);

  const handleMapReady = useCallback(() => {
    setTracksMarkerViews(true);
    if (navMode === 'navigating') applyNavCamera();
    else applyOverviewRegion();
    setTimeout(() => setTracksMarkerViews(false), 2500);
  }, [navMode, applyNavCamera, applyOverviewRegion]);

  const isNext = (stop: RouteStop) => plan?.siguienteParada?.key === stop.key;

  const navGuidance = useMemo(() => {
    if (navMode !== 'navigating' || !navLeg?.steps) return null;
    return buildNavGuidance(navLeg.steps, repartidorLocation);
  }, [navMode, navLeg?.steps, repartidorLocation]);

  const validPolylines = polylines
    .map((coords) =>
      coords.filter(
        (c) =>
          typeof c.latitude === 'number' &&
          typeof c.longitude === 'number' &&
          !isNaN(c.latitude) &&
          !isNaN(c.longitude),
      ),
    )
    .filter((c) => c.length >= 2);

  const navPolyline =
    navLeg && navLeg.coordinates.length >= 2 ? navLeg.coordinates : null;

  return (
    <View style={styles.container}>
      <MapView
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
        {repartidorLocation && navMode !== 'navigating' && (
          <Marker
            coordinate={repartidorLocation}
            title="Tu ubicación"
            anchor={{ x: 0.5, y: 0.5 }}
            zIndex={10}
            tracksViewChanges={tracksMarkerViews}
          >
            <MapPointMarker glyph="🛵" color={MARKER_COLORS.rider} />
          </Marker>
        )}

        {navMode !== 'navigating' &&
          [...pickupGroups.entries()].map(([businessId, g]) => (
          <Marker
            key={`business-${businessId}`}
            coordinate={g.coords}
            title={g.name}
            anchor={{ x: 0.5, y: 0.5 }}
            zIndex={5}
            tracksViewChanges={tracksMarkerViews}
          >
            <MapPointMarker
              glyph="🏪"
              color={MARKER_COLORS.business}
              highlight={
                plan?.siguienteParada?.kind === 'pickup' &&
                plan.siguienteParada.businessId === businessId
              }
              badge={g.count > 1 ? String(g.count) : undefined}
            />
          </Marker>
          ))}

        {(navMode !== 'navigating' ? deliveryStops : deliveryStops.filter(isNext)).map((stop) => (
          <Marker
            key={stop.key}
            coordinate={stop.coordinates}
            title={`Pedido #${stop.orderIds[0]}`}
            anchor={{ x: 0.5, y: 0.5 }}
            zIndex={5}
            tracksViewChanges={tracksMarkerViews}
          >
            <MapPointMarker
              glyph="🏠"
              color={MARKER_COLORS.destination}
              highlight={isNext(stop)}
            />
          </Marker>
        ))}

        {navMode === 'overview' &&
          validPolylines.map((coords, i) => (
            <Polyline
              key={`seg-${i}-${coords.length}`}
              coordinates={coords}
              strokeColor={i === 0 ? '#4f46e5' : '#10b981'}
              strokeWidth={5}
              lineDashPattern={i === 0 && !repartidorLocation ? [6, 4] : undefined}
              lineCap="round"
              lineJoin="round"
            />
          ))}

        {navMode === 'navigating' && navPolyline ? (
          <>
            <Polyline
              key="nav-leg-glow"
              coordinates={navPolyline}
              strokeColor="rgba(79, 70, 229, 0.25)"
              strokeWidth={14}
              lineCap="round"
              lineJoin="round"
            />
            <Polyline
              key="nav-leg"
              coordinates={navPolyline}
              strokeColor={riderUi.accent}
              strokeWidth={8}
              lineCap="round"
              lineJoin="round"
            />
          </>
        ) : null}
      </MapView>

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
        <TouchableOpacity style={styles.recenterBtn} onPress={() => applyNavCamera(true)}>
          <MaterialCommunityIcons name="crosshairs-gps" size={22} color={riderUi.ink} />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity style={styles.recenterBtn} onPress={applyOverviewRegion}>
          <MaterialCommunityIcons name="fit-to-screen-outline" size={22} color={riderUi.ink} />
        </TouchableOpacity>
      )}

      {!repartidorLocation && !loading && (
        <View style={styles.gpsHint} pointerEvents="none">
          <Text style={styles.gpsHintText}>Activá el GPS para navegar con tu ubicación</Text>
        </View>
      )}
    </View>
  );
}

const markerStyles = StyleSheet.create({
  wrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  wrapHighlight: {
    borderWidth: 4,
    transform: [{ scale: 1.08 }],
  },
  glyph: { fontSize: 20, lineHeight: 24, textAlign: 'center' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
});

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
