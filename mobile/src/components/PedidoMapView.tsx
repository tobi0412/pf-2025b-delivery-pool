import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { View, StyleSheet, Text, Dimensions } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT, Region } from 'react-native-maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { PedidoResponse, OrderStatus } from '../types/pedido';
import { Coordinates, geocodingService } from '../services/geocoding.service';
import { routeService, RouteCoordinate } from '../services/route.service';
import { ubicacionApi } from '../services/api.service';
import { coordinatesFromStored } from '../utils/coordinates';
import WhatsAppContactButton from './WhatsAppContactButton';
import { riderBusinessWhatsAppMessage } from '../utils/whatsapp';

interface PedidoMapViewProps {
  pedido: PedidoResponse;
  repartidorLocation?: Coordinates | null;
}

type MciName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const MARKER_COLORS = {
  rider: '#8b5cf6',
  business: '#3b82f6',
  destination: '#10b981',
} as const;

const { width, height } = Dimensions.get('window');
const ASPECT_RATIO = width / height;
const LATITUDE_DELTA = 0.02;
const LONGITUDE_DELTA = LATITUDE_DELTA * ASPECT_RATIO;
const REGION_PADDING = 1.4;
const ZOOM_ANIMATION_MS = 300;

const routeCache = new Map<string, {
  route1: RouteCoordinate[];
  route2: RouteCoordinate[];
  info: RouteInfo | null;
}>();

type RouteInfo = {
  distance1?: string;
  duration1?: string;
  distance2?: string;
  duration2?: string;
  totalDistance?: string;
  totalDuration?: string;
};

const MAX_CACHE_SIZE = 50;
const cleanCache = () => {
  if (routeCache.size > MAX_CACHE_SIZE) {
    const entriesToDelete = Math.floor(routeCache.size / 2);
    const keys = Array.from(routeCache.keys());
    for (let i = 0; i < entriesToDelete; i++) {
      routeCache.delete(keys[i]);
    }
  }
};

function regionFromPoints(points: Coordinates[]): Region {
  if (points.length === 0) {
    return {
      latitude: -34.6037,
      longitude: -58.3816,
      latitudeDelta: LATITUDE_DELTA * 5,
      longitudeDelta: LONGITUDE_DELTA * 5,
    };
  }

  const minLat = Math.min(...points.map((p) => p.latitude));
  const maxLat = Math.max(...points.map((p) => p.latitude));
  const minLng = Math.min(...points.map((p) => p.longitude));
  const maxLng = Math.max(...points.map((p) => p.longitude));

  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;
  const latDelta = Math.max((maxLat - minLat) * REGION_PADDING, LATITUDE_DELTA);
  const lngDelta = Math.max((maxLng - minLng) * REGION_PADDING, LONGITUDE_DELTA);

  return {
    latitude: centerLat,
    longitude: centerLng,
    latitudeDelta: latDelta,
    longitudeDelta: lngDelta,
  };
}

/** Marcador en mapa: emoji en Text (los iconos vectoriales no se rasterizan en Marker). */
function MapPointMarker({ glyph, color }: { glyph: string; color: string }) {
  return (
    <View style={[markerStyles.wrap, { borderColor: color }]} collapsable={false}>
      <Text style={markerStyles.glyph}>{glyph}</Text>
    </View>
  );
}

function MapLegend() {
  const items: { icon: MciName; color: string; label: string }[] = [
    { icon: 'moped', color: MARKER_COLORS.rider, label: 'Vos' },
    { icon: 'store', color: MARKER_COLORS.business, label: 'Local' },
    { icon: 'home-map-marker', color: MARKER_COLORS.destination, label: 'Entrega' },
  ];

  return (
    <View style={styles.legend} pointerEvents="none">
      {items.map((item) => (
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

export default function PedidoMapView({ pedido, repartidorLocation }: PedidoMapViewProps) {
  const mapRef = useRef<MapView>(null);
  const [error, setError] = useState<string | null>(null);
  const [repartidorCoords, setRepartidorCoords] = useState<Coordinates | null>(repartidorLocation || null);
  const [comercioCoords, setComercioCoords] = useState<Coordinates | null>(null);
  const [destinoCoords, setDestinoCoords] = useState<Coordinates | null>(null);
  const [route1Coordinates, setRoute1Coordinates] = useState<RouteCoordinate[]>([]);
  const [route2Coordinates, setRoute2Coordinates] = useState<RouteCoordinate[]>([]);
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);

  const loadingRef = useRef(false);
  const pedidoIdRef = useRef<number | null>(null);
  const [tracksMarkerViews, setTracksMarkerViews] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    if (pedidoIdRef.current !== pedido.id) {
      pedidoIdRef.current = pedido.id;
      setComercioCoords(null);
      setDestinoCoords(null);
      setRoute1Coordinates([]);
      setRoute2Coordinates([]);
      setRouteInfo(null);
      setError(null);
      loadingRef.current = false;
    }

    if (repartidorLocation) {
      setRepartidorCoords(repartidorLocation);
    }
  }, [pedido.id, repartidorLocation]);

  const cargarMapaYRuta = useCallback(
    async (cacheKey: string | undefined, comercio: Coordinates, destino: Coordinates) => {
      const currentRepartidorCoords = repartidorLocation || repartidorCoords;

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
            /* sin ruta */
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
          /* sin ruta */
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
          /* sin ruta */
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

      setRoute1Coordinates(valid(route1));
      setRoute2Coordinates(valid(route2));
      setRouteInfo(info);
    },
    [pedido.status, repartidorLocation, repartidorCoords],
  );

  useEffect(() => {
    let isMounted = true;
    let cancelled = false;

    const cargarTodo = async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (!isMounted || cancelled || loadingRef.current) return;

      loadingRef.current = true;

      try {
        setError(null);

        let comercio = coordinatesFromStored(
          pedido.business.latitude,
          pedido.business.longitude,
        );
        let destino = coordinatesFromStored(
          pedido.destination_latitude,
          pedido.destination_longitude,
        );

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
          setError(
            'No hay coordenadas guardadas ni se pudo geocodificar el local o el destino (sin dirección o sin red). Revisá el pedido en el servidor o la clave Geoapify.',
          );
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

        setComercioCoords(comercio);
        setDestinoCoords(destino);

        const currentRepartidorCoords = repartidorLocation || repartidorCoords;
        const cacheKey = `${pedido.id}-${pedido.status}-${repartidorLocation?.latitude}-${repartidorLocation?.longitude}`;

        if (routeCache.has(cacheKey)) {
          const cached = routeCache.get(cacheKey)!;
          if (isMounted && !cancelled) {
            setRoute1Coordinates(cached.route1);
            setRoute2Coordinates(cached.route2);
            setRouteInfo(cached.info);
          }
        } else {
          await cargarMapaYRuta(cacheKey, comercio, destino);
        }
      } catch {
        if (isMounted && !cancelled) {
          setError('Error cargando el mapa');
        }
      } finally {
        loadingRef.current = false;
      }
    };

    cargarTodo();

    return () => {
      cancelled = true;
      isMounted = false;
      loadingRef.current = false;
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
    repartidorCoords,
    repartidorLocation,
  ]);

  const currentRepartidorCoords = repartidorLocation || repartidorCoords;

  const mapRegion: Region = useMemo(() => {
    if (!comercioCoords || !destinoCoords) {
      return regionFromPoints([]);
    }

    let focusPoints: Coordinates[];

    if (pedido.status === OrderStatus.IN_TRAVEL && currentRepartidorCoords) {
      focusPoints = [currentRepartidorCoords, destinoCoords];
    } else if (pedido.status === OrderStatus.ASSIGNED && currentRepartidorCoords) {
      focusPoints = [currentRepartidorCoords, comercioCoords];
    } else {
      focusPoints = [comercioCoords, destinoCoords];
    }

    return regionFromPoints(focusPoints);
  }, [comercioCoords, destinoCoords, currentRepartidorCoords, pedido.status]);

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
    setTracksMarkerViews(true);
    if (!comercioCoords || !destinoCoords) return;
    mapRef.current?.animateToRegion(mapRegion, ZOOM_ANIMATION_MS);
    setTimeout(() => setTracksMarkerViews(false), 1200);
  }, [comercioCoords, destinoCoords, mapRegion]);

  const applyMapRegion = useCallback(() => {
    if (!mapReady || !comercioCoords || !destinoCoords) return;
    mapRef.current?.animateToRegion(mapRegion, ZOOM_ANIMATION_MS);
  }, [mapReady, comercioCoords, destinoCoords, mapRegion]);

  useEffect(() => {
    applyMapRegion();
  }, [regionKey, applyMapRegion]);

  useEffect(() => {
    if (!comercioCoords || !destinoCoords) return;
    setTracksMarkerViews(true);
    const timer = setTimeout(() => setTracksMarkerViews(false), 1200);
    return () => clearTimeout(timer);
  }, [
    comercioCoords?.latitude,
    comercioCoords?.longitude,
    destinoCoords?.latitude,
    destinoCoords?.longitude,
    currentRepartidorCoords?.latitude,
    currentRepartidorCoords?.longitude,
    pedido.id,
  ]);

  const validRoute1 = useMemo(
    () =>
      route1Coordinates.filter(
        (c) =>
          typeof c.latitude === 'number' &&
          typeof c.longitude === 'number' &&
          !isNaN(c.latitude) &&
          !isNaN(c.longitude),
      ),
    [route1Coordinates],
  );

  const validRoute2 = useMemo(
    () =>
      route2Coordinates.filter(
        (c) =>
          typeof c.latitude === 'number' &&
          typeof c.longitude === 'number' &&
          !isNaN(c.latitude) &&
          !isNaN(c.longitude),
      ),
    [route2Coordinates],
  );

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
        {mapReady && currentRepartidorCoords && (
          <Marker
            coordinate={currentRepartidorCoords}
            title="Tu ubicación"
            description="Repartidor"
            anchor={{ x: 0.5, y: 0.5 }}
            zIndex={3}
            tracksViewChanges={tracksMarkerViews}
          >
            <MapPointMarker glyph="🛵" color={MARKER_COLORS.rider} />
          </Marker>
        )}

        {mapReady && comercioCoords && (
          <Marker
            coordinate={comercioCoords}
            title="Recoger en"
            description={pedido.business.name}
            anchor={{ x: 0.5, y: 0.5 }}
            zIndex={2}
            tracksViewChanges={tracksMarkerViews}
          >
            <MapPointMarker glyph="🏪" color={MARKER_COLORS.business} />
          </Marker>
        )}

        {mapReady && destinoCoords && (
          <Marker
            coordinate={destinoCoords}
            title="Entregar en"
            description={pedido.destination_address}
            anchor={{ x: 0.5, y: 0.5 }}
            zIndex={2}
            tracksViewChanges={tracksMarkerViews}
          >
            <MapPointMarker glyph="🏠" color={MARKER_COLORS.destination} />
          </Marker>
        )}

        {validRoute1.length >= 2 && (
          <Polyline
            coordinates={validRoute1}
            strokeColor={pedido.status === OrderStatus.ASSIGNED ? '#3b82f6' : '#8b5cf6'}
            strokeWidth={6}
            lineDashPattern={pedido.status === OrderStatus.ASSIGNED ? [5, 5] : undefined}
            lineCap="round"
            lineJoin="round"
            tappable={false}
            zIndex={1}
          />
        )}

        {validRoute2.length >= 2 && (
          <Polyline
            coordinates={validRoute2}
            strokeColor="#f59e0b"
            strokeWidth={6}
            lineDashPattern={[8, 4]}
            lineCap="round"
            lineJoin="round"
            tappable={false}
            zIndex={1}
          />
        )}
      </MapView>

      <MapLegend />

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

      {routeInfo && (
        <View style={styles.routeInfoCardBottom} pointerEvents="none">
          {pedido.status === OrderStatus.ASSIGNED && routeInfo.distance1 && routeInfo.distance2 ? (
            <>
              <View style={styles.routeInfoRow}>
                <View style={styles.routeInfoItem}>
                  <View style={styles.iconContainer}>
                    <MaterialCommunityIcons name="map-marker-distance" size={18} color="#3b82f6" />
                  </View>
                  <View>
                    <Text style={styles.routeInfoLabel}>Al local</Text>
                    <Text style={styles.routeInfoValue}>{routeInfo.distance1}</Text>
                    <Text style={styles.routeInfoSubValue}>{routeInfo.duration1}</Text>
                  </View>
                </View>
                <View style={styles.routeInfoDivider} />
                <View style={styles.routeInfoItem}>
                  <View style={styles.iconContainer}>
                    <MaterialCommunityIcons name="map-marker-distance" size={18} color="#f59e0b" />
                  </View>
                  <View>
                    <Text style={styles.routeInfoLabel}>Al destino</Text>
                    <Text style={styles.routeInfoValue}>{routeInfo.distance2}</Text>
                    <Text style={styles.routeInfoSubValue}>{routeInfo.duration2}</Text>
                  </View>
                </View>
              </View>
              {routeInfo.totalDistance && (
                <View style={styles.totalRouteInfo}>
                  <Text style={styles.totalRouteLabel}>
                    Total: {routeInfo.totalDistance} · {routeInfo.totalDuration}
                  </Text>
                </View>
              )}
            </>
          ) : (
            <View style={styles.routeInfoRow}>
              <View style={styles.routeInfoItem}>
                <View style={styles.iconContainer}>
                  <MaterialCommunityIcons name="map-marker-distance" size={18} color="#8b5cf6" />
                </View>
                <View>
                  <Text style={styles.routeInfoLabel}>Distancia</Text>
                  <Text style={styles.routeInfoValue}>{routeInfo.totalDistance || 'N/A'}</Text>
                </View>
              </View>
              <View style={styles.routeInfoDivider} />
              <View style={styles.routeInfoItem}>
                <View style={styles.iconContainer}>
                  <MaterialCommunityIcons name="clock-outline" size={18} color="#f59e0b" />
                </View>
                <View>
                  <Text style={styles.routeInfoLabel}>Tiempo est.</Text>
                  <Text style={styles.routeInfoValue}>{routeInfo.totalDuration || 'N/A'}</Text>
                </View>
              </View>
            </View>
          )}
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 6,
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
  container: {
    flex: 1,
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 4,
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
  routeInfoCardBottom: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    backgroundColor: 'rgba(255,255,255,0.96)',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 6,
  },
  routeInfoRow: {
    flexDirection: 'row',
  },
  routeInfoItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f3f4f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  routeInfoDivider: {
    width: 1,
    backgroundColor: '#e5e7eb',
    marginHorizontal: 8,
  },
  routeInfoLabel: {
    fontSize: 10,
    color: '#6b7280',
    marginBottom: 2,
  },
  routeInfoValue: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  routeInfoSubValue: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 2,
  },
  totalRouteInfo: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  totalRouteLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2c3e50',
    textAlign: 'center',
  },
});
