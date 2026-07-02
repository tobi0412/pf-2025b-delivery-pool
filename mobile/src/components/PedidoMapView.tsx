import React, { useEffect, useMemo, useRef, useCallback, useState } from 'react';
import { View, StyleSheet, Text, useWindowDimensions } from 'react-native';
import MapView, { PROVIDER_DEFAULT } from 'react-native-maps';
import { PedidoResponse, OrderStatus } from '../types/pedido';
import type { Coordinates } from '../services/geocoding.service';
import WhatsAppContactButton from './WhatsAppContactButton';
import { riderBusinessWhatsAppMessage } from '../utils/whatsapp';
import { PedidoMapLegend, PedidoMapMarkers } from './PedidoMapMarkers';
import PedidoMapRouteInfoCard from './PedidoMapRouteInfoCard';
import { usePedidoMapRoute } from './pedido-map-view-state';

type PedidoMapViewProps = {
  pedido: PedidoResponse;
  repartidorLocation?: Coordinates | null;
};

const LATITUDE_DELTA = 0.02;
const ZOOM_ANIMATION_MS = 300;
const MARKER_TRACKING_MS = 1200;

function useMarkerViewTracking(layoutKey: string) {
  const [tracksMarkerViews, setTracksMarkerViews] = useState(true);
  const prevLayoutKey = useRef(layoutKey);

  if (prevLayoutKey.current !== layoutKey) {
    prevLayoutKey.current = layoutKey;
    setTracksMarkerViews(true);
  }

  useEffect(() => {
    if (!tracksMarkerViews) return;
    const timer = setTimeout(() => setTracksMarkerViews(false), MARKER_TRACKING_MS);
    return () => clearTimeout(timer);
  }, [layoutKey, tracksMarkerViews]);

  const bumpMarkerTracking = useCallback(() => {
    setTracksMarkerViews(true);
  }, []);

  return { tracksMarkerViews, bumpMarkerTracking };
}

export default function PedidoMapView({ pedido, repartidorLocation }: PedidoMapViewProps) {
  const { width, height } = useWindowDimensions();
  const longitudeDelta = LATITUDE_DELTA * (width / height);
  const mapRef = useRef<MapView>(null);
  const { error, comercioCoords, destinoCoords, routeInfo, validRoute1, validRoute2, mapRegion } =
    usePedidoMapRoute({
      pedido,
      repartidorLocation,
      longitudeDelta,
    });
  const [mapReady, setMapReady] = useState(false);
  const currentRepartidorCoords = repartidorLocation ?? null;

  const markerLayoutKey = useMemo(
    () =>
      [
        pedido.id,
        comercioCoords?.latitude,
        comercioCoords?.longitude,
        destinoCoords?.latitude,
        destinoCoords?.longitude,
        currentRepartidorCoords?.latitude,
        currentRepartidorCoords?.longitude,
      ].join('|'),
    [
      pedido.id,
      comercioCoords?.latitude,
      comercioCoords?.longitude,
      destinoCoords?.latitude,
      destinoCoords?.longitude,
      currentRepartidorCoords?.latitude,
      currentRepartidorCoords?.longitude,
    ],
  );

  const { tracksMarkerViews, bumpMarkerTracking } = useMarkerViewTracking(markerLayoutKey);

  const regionKey = useMemo(
    () =>
      [
        pedido.status,
        mapRegion.latitude.toFixed(5),
        mapRegion.longitude.toFixed(5),
        mapRegion.latitudeDelta.toFixed(5),
      ].join('|'),
    [mapRegion, pedido.status],
  );

  const handleMapReady = useCallback(() => {
    setMapReady(true);
    bumpMarkerTracking();
    if (!comercioCoords || !destinoCoords) return;
    mapRef.current?.animateToRegion(mapRegion, ZOOM_ANIMATION_MS);
  }, [comercioCoords, destinoCoords, mapRegion, bumpMarkerTracking]);

  const applyMapRegion = useCallback(() => {
    if (!mapReady || !comercioCoords || !destinoCoords) return;
    mapRef.current?.animateToRegion(mapRegion, ZOOM_ANIMATION_MS);
  }, [mapReady, comercioCoords, destinoCoords, mapRegion]);

  useEffect(() => {
    applyMapRegion();
  }, [regionKey, applyMapRegion]);

  if (error && !comercioCoords && !destinoCoords) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>⚠️</Text>
        <Text style={styles.errorMessage}>{error}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_DEFAULT}
        style={styles.map}
        initialRegion={mapRegion}
        onMapReady={handleMapReady}
        showsUserLocation={false}
        showsMyLocationButton={false}
      >
        <PedidoMapMarkers
          mapReady={mapReady}
          pedidoStatus={pedido.status}
          businessName={pedido.business.name}
          destinationAddress={pedido.destination_address}
          repartidorCoords={currentRepartidorCoords}
          comercioCoords={comercioCoords}
          destinoCoords={destinoCoords}
          route1={validRoute1}
          route2={validRoute2}
          tracksMarkerViews={tracksMarkerViews}
        />
      </MapView>
      <PedidoMapLegend />

      {pedido.status === OrderStatus.ASSIGNED || pedido.status === OrderStatus.IN_TRAVEL ? (
        <View style={styles.waOverlay} pointerEvents="box-none">
          <WhatsAppContactButton
            phone={pedido.business.phone}
            message={riderBusinessWhatsAppMessage(pedido.business.name, [pedido.id])}
            label="Comercio"
            compact
          />
        </View>
      ) : null}

      <PedidoMapRouteInfoCard pedidoStatus={pedido.status} routeInfo={routeInfo} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  waOverlay: {
    position: 'absolute',
    top: 56,
    right: 10,
    zIndex: 5,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    padding: 20,
  },
  errorText: {
    fontSize: 48,
    marginBottom: 10,
  },
  errorMessage: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
  },
});
