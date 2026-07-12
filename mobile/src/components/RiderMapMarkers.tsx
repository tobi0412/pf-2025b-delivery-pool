import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { Marker, Polyline } from 'react-native-maps';
import type { Coordinates, RiderPosition } from '../services/geocoding.service';
import type { RouteCoordinate } from '../services/route.service';
import type { RouteStop } from '../utils/rider-route-plan';

const MARKER_COLORS = {
  rider: '#8b5cf6',
  business: '#3b82f6',
  destination: '#10b981',
} as const;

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

type PickupGroup = { coords: Coordinates; count: number; name: string };

type RiderMapMarkersProps = {
  navMode: 'overview' | 'navigating';
  repartidorLocation: RiderPosition | null;
  pickupGroups: Map<number, PickupGroup>;
  deliveryStops: RouteStop[];
  nextStopKey: string | null;
  nextPickupBusinessId: number | null;
  tracksMarkerViews: boolean;
  validPolylines: RouteCoordinate[][];
  navPolyline: RouteCoordinate[] | null;
};

export default function RiderMapMarkers({
  navMode,
  repartidorLocation,
  pickupGroups,
  deliveryStops,
  nextStopKey,
  nextPickupBusinessId,
  tracksMarkerViews,
  validPolylines,
  navPolyline,
}: RiderMapMarkersProps) {
  const overviewMode = navMode === 'overview';
  const renderDeliveryStops = overviewMode
    ? deliveryStops
    : deliveryStops.filter((stop) => stop.key === nextStopKey);

  return (
    <>
      {repartidorLocation && overviewMode ? (
        <Marker
          identifier="rider"
          coordinate={repartidorLocation}
          title="Tu ubicación"
          anchor={{ x: 0.5, y: 0.5 }}
          zIndex={10}
          tracksViewChanges={tracksMarkerViews}
        >
          <MapPointMarker glyph="🛵" color={MARKER_COLORS.rider} />
        </Marker>
      ) : null}

      {overviewMode
        ? [...pickupGroups.entries()].map(([businessId, g]) => (
            <Marker
              key={`business-${businessId}`}
              identifier={`business-${businessId}`}
              coordinate={g.coords}
              title={g.name}
              anchor={{ x: 0.5, y: 0.5 }}
              zIndex={5}
              tracksViewChanges={tracksMarkerViews}
            >
              <MapPointMarker
                glyph="🏪"
                color={MARKER_COLORS.business}
                highlight={nextPickupBusinessId === businessId}
                badge={g.count > 1 ? String(g.count) : undefined}
              />
            </Marker>
          ))
        : null}

      {renderDeliveryStops.map((stop) => (
        <Marker
          key={stop.key}
          identifier={stop.key}
          coordinate={stop.coordinates}
          title={`Pedido #${stop.orderIds[0]}`}
          anchor={{ x: 0.5, y: 0.5 }}
          zIndex={5}
          tracksViewChanges={tracksMarkerViews}
        >
          <MapPointMarker
            glyph="🏠"
            color={MARKER_COLORS.destination}
            highlight={stop.key === nextStopKey}
          />
        </Marker>
      ))}

      {overviewMode
        ? validPolylines.map((coords, i) => (
            <Polyline
              key={`seg-${i}`}
              coordinates={coords}
              strokeColor={i === 0 ? '#4f46e5' : '#10b981'}
              strokeWidth={5}
              lineDashPattern={i === 0 && !repartidorLocation ? [6, 4] : undefined}
              lineCap="round"
              lineJoin="round"
            />
          ))
        : null}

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
            strokeColor="#4f46e5"
            strokeWidth={8}
            lineCap="round"
            lineJoin="round"
          />
        </>
      ) : null}
    </>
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
    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.25)',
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
