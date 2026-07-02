import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Marker, Polyline } from 'react-native-maps';
import type { ComponentProps } from 'react';
import { OrderStatus, type OrderStatusType } from '../types/pedido';
import type { Coordinates } from '../services/geocoding.service';
import type { RouteCoordinate } from '../services/route.service';

type MciName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const MARKER_COLORS = {
  rider: '#8b5cf6',
  business: '#3b82f6',
  destination: '#10b981',
} as const;

const LEGEND_ITEMS: { icon: MciName; color: string; label: string }[] = [
  { icon: 'moped', color: MARKER_COLORS.rider, label: 'Vos' },
  { icon: 'store', color: MARKER_COLORS.business, label: 'Local' },
  { icon: 'home-map-marker', color: MARKER_COLORS.destination, label: 'Entrega' },
];

function MapPointMarker({ glyph, color }: { glyph: string; color: string }) {
  return (
    <View style={[markerStyles.wrap, { borderColor: color }]} collapsable={false}>
      <Text style={markerStyles.glyph}>{glyph}</Text>
    </View>
  );
}

type PedidoMapMarkersProps = {
  mapReady: boolean;
  pedidoStatus: OrderStatusType;
  businessName: string;
  destinationAddress: string;
  repartidorCoords?: Coordinates | null;
  comercioCoords: Coordinates | null;
  destinoCoords: Coordinates | null;
  route1: RouteCoordinate[];
  route2: RouteCoordinate[];
  tracksMarkerViews: boolean;
};

export function PedidoMapMarkers({
  mapReady,
  pedidoStatus,
  businessName,
  destinationAddress,
  repartidorCoords,
  comercioCoords,
  destinoCoords,
  route1,
  route2,
  tracksMarkerViews,
}: PedidoMapMarkersProps) {
  return (
    <>
      {mapReady && repartidorCoords ? (
        <Marker
          coordinate={repartidorCoords}
          title="Tu ubicación"
          description="Repartidor"
          anchor={{ x: 0.5, y: 0.5 }}
          zIndex={3}
          tracksViewChanges={tracksMarkerViews}
        >
          <MapPointMarker glyph="🛵" color={MARKER_COLORS.rider} />
        </Marker>
      ) : null}
      {mapReady && comercioCoords ? (
        <Marker
          coordinate={comercioCoords}
          title="Recoger en"
          description={businessName}
          anchor={{ x: 0.5, y: 0.5 }}
          zIndex={2}
          tracksViewChanges={tracksMarkerViews}
        >
          <MapPointMarker glyph="🏪" color={MARKER_COLORS.business} />
        </Marker>
      ) : null}
      {mapReady && destinoCoords ? (
        <Marker
          coordinate={destinoCoords}
          title="Entregar en"
          description={destinationAddress}
          anchor={{ x: 0.5, y: 0.5 }}
          zIndex={2}
          tracksViewChanges={tracksMarkerViews}
        >
          <MapPointMarker glyph="🏠" color={MARKER_COLORS.destination} />
        </Marker>
      ) : null}

      {route1.length >= 2 ? (
        <Polyline
          coordinates={route1}
          strokeColor={pedidoStatus === OrderStatus.ASSIGNED ? '#3b82f6' : '#8b5cf6'}
          strokeWidth={6}
          lineDashPattern={pedidoStatus === OrderStatus.ASSIGNED ? [5, 5] : undefined}
          lineCap="round"
          lineJoin="round"
          tappable={false}
          zIndex={1}
        />
      ) : null}
      {route2.length >= 2 ? (
        <Polyline
          coordinates={route2}
          strokeColor="#f59e0b"
          strokeWidth={6}
          lineDashPattern={[8, 4]}
          lineCap="round"
          lineJoin="round"
          tappable={false}
          zIndex={1}
        />
      ) : null}
    </>
  );
}

export function PedidoMapLegend() {
  return (
    <View style={styles.legend} pointerEvents="none">
      {LEGEND_ITEMS.map((item) => (
        <View key={item.label} style={styles.legendItem}>
          <View style={[markerStyles.legendDot, { borderColor: item.color }]}>
            <MaterialCommunityIcons name={item.icon} size={14} color={item.color} />
          </View>
          <Text style={styles.legendLabel}>{item.label}</Text>
        </View>
      ))}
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
    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.25)',
  },
  glyph: {
    fontSize: 20,
    lineHeight: 24,
    textAlign: 'center',
  },
  legendDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#ffffff',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const styles = StyleSheet.create({
  legend: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    boxShadow: '0px 1px 3px rgba(0, 0, 0, 0.12)',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
});
