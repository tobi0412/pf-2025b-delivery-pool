import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Text, ActivityIndicator } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT, Region } from 'react-native-maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { PedidoResponse } from '../types/pedido';
import type { Coordinates } from '../services/geocoding.service';
import { routeService, RouteCoordinate } from '../services/route.service';
import {
  buildRiderRoutePlan,
  resolveActiveOrderCoordinates,
  riderRoutePlanSignature,
  type RiderRoutePlan,
  type RouteStop,
} from '../utils/rider-route-plan';

const MARKER_COLORS = {
  rider: '#8b5cf6',
  business: '#3b82f6',
  destination: '#10b981',
} as const;

const REGION_PADDING = 1.4;
const LATITUDE_DELTA = 0.02;
const ZOOM_ANIMATION_MS = 400;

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

type Props = {
  pedidosActivos: PedidoResponse[];
  repartidorLocation: Coordinates | null;
  onPlanReady?: (plan: RiderRoutePlan) => void;
};

function routeLoadKey(
  pedidos: PedidoResponse[],
  location: Coordinates | null,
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
}: Props) {
  const mapRef = useRef<MapView>(null);
  const onPlanReadyRef = useRef(onPlanReady);
  onPlanReadyRef.current = onPlanReady;
  const lastPlanSigRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<RiderRoutePlan | null>(null);
  const [polylines, setPolylines] = useState<RouteCoordinate[][]>([]);
  const [tracksMarkerViews, setTracksMarkerViews] = useState(true);

  const loadKey = useMemo(
    () => routeLoadKey(pedidosActivos, repartidorLocation),
    [pedidosActivos, repartidorLocation],
  );

  useEffect(() => {
    const t = setTimeout(() => setTracksMarkerViews(false), 2500);
    return () => clearTimeout(t);
  }, [pedidosActivos, repartidorLocation, plan?.siguienteParada?.key]);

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

  const applyRegion = useCallback(() => {
    mapRef.current?.animateToRegion(mapRegion, ZOOM_ANIMATION_MS);
  }, [mapRegion]);

  useEffect(() => {
    applyRegion();
  }, [applyRegion, plan?.siguienteParada?.key, repartidorLocation?.latitude]);

  const handleMapReady = useCallback(() => {
    setTracksMarkerViews(true);
    applyRegion();
    setTimeout(() => setTracksMarkerViews(false), 2500);
  }, [applyRegion]);

  const isNext = (stop: RouteStop) => plan?.siguienteParada?.key === stop.key;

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

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_DEFAULT}
        style={styles.map}
        initialRegion={mapRegion}
        onMapReady={handleMapReady}
        showsUserLocation
        showsMyLocationButton
        followsUserLocation={false}
      >
        {repartidorLocation && (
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

        {[...pickupGroups.entries()].map(([businessId, g]) => (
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

        {deliveryStops.map((stop) => (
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

        {validPolylines.map((coords, i) => (
          <Polyline
            key={`seg-${i}-${coords.length}`}
            coordinates={coords}
            strokeColor={i === 0 ? '#3b82f6' : '#10b981'}
            strokeWidth={6}
            lineDashPattern={i === 0 && !repartidorLocation ? [6, 4] : undefined}
            lineCap="round"
            lineJoin="round"
          />
        ))}
      </MapView>

      {loading && (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color="#667eea" />
        </View>
      )}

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
      </View>

      {!repartidorLocation && !loading && (
        <View style={styles.gpsHint} pointerEvents="none">
          <Text style={styles.gpsHintText}>Activá el GPS para ver tu ubicación en el mapa</Text>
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
  container: { flex: 1, backgroundColor: '#e5e7eb' },
  map: { ...StyleSheet.absoluteFillObject },
  loadingOverlay: {
    position: 'absolute',
    top: 52,
    right: 12,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 8,
    padding: 8,
  },
  legend: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 10,
    padding: 8,
    elevation: 4,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendLabel: { fontSize: 11, fontWeight: '600', color: '#374151' },
  gpsHint: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(255,255,251,0.95)',
    padding: 8,
    borderRadius: 8,
  },
  gpsHintText: { fontSize: 12, color: '#6b7280', textAlign: 'center' },
});
