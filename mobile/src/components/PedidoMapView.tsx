import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ActivityIndicator, Text, Dimensions } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';
import { PedidoResponse } from '../types/pedido';
import { geocodingService, Coordinates } from '../services/geocoding.service';
import { routeService, RouteCoordinate } from '../services/route.service';

interface PedidoMapViewProps {
  pedido: PedidoResponse;
}

const { width, height } = Dimensions.get('window');
const ASPECT_RATIO = width / height;
const LATITUDE_DELTA = 0.02;
const LONGITUDE_DELTA = LATITUDE_DELTA * ASPECT_RATIO;

export default function PedidoMapView({ pedido }: PedidoMapViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [origenCoords, setOrigenCoords] = useState<Coordinates | null>(null);
  const [destinoCoords, setDestinoCoords] = useState<Coordinates | null>(null);
  const [routeCoordinates, setRouteCoordinates] = useState<RouteCoordinate[]>([]);
  const [routeInfo, setRouteInfo] = useState<{ distance: string; duration: string } | null>(null);

  useEffect(() => {
    cargarMapaYRuta();
  }, [pedido]);

  const cargarMapaYRuta = async () => {
    try {
      setLoading(true);
      setError(null);

      // Geocodificar origen (comercio)
      const origen = await geocodingService.geocodeWithCache(pedido.comercio.direccion);
      if (!origen) {
        setError('No se pudo encontrar la ubicación del comercio');
        return;
      }
      setOrigenCoords(origen);

      // Geocodificar destino
      const destino = await geocodingService.geocodeWithCache(pedido.direccionDestino);
      if (!destino) {
        setError('No se pudo encontrar la dirección de destino');
        return;
      }
      setDestinoCoords(destino);

      // Calcular ruta
      try {
        const route = await routeService.calculateRoute(origen, destino);
        setRouteCoordinates(route.coordinates);
        setRouteInfo({
          distance: routeService.formatDistance(route.distance),
          duration: routeService.formatDuration(route.duration),
        });
      } catch (routeError) {
        console.warn('Error calculando ruta, mostrando solo marcadores:', routeError);
        // Continuar mostrando los marcadores aunque falle la ruta
      }
    } catch (error) {
      console.error('Error cargando mapa:', error);
      setError('Error cargando el mapa');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#667eea" />
        <Text style={styles.loadingText}>Cargando mapa...</Text>
      </View>
    );
  }

  if (error || !origenCoords || !destinoCoords) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>⚠️</Text>
        <Text style={styles.errorMessage}>{error || 'No se pudo cargar el mapa'}</Text>
      </View>
    );
  }

  // Calcular región para mostrar ambos puntos
  const minLat = Math.min(origenCoords.latitude, destinoCoords.latitude);
  const maxLat = Math.max(origenCoords.latitude, destinoCoords.latitude);
  const minLng = Math.min(origenCoords.longitude, destinoCoords.longitude);
  const maxLng = Math.max(origenCoords.longitude, destinoCoords.longitude);

  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;
  const latDelta = (maxLat - minLat) * 1.5; // 1.5 para dar margen
  const lngDelta = (maxLng - minLng) * 1.5;

  return (
    <View style={styles.container}>
      <MapView
        provider={PROVIDER_DEFAULT}
        style={styles.map}
        initialRegion={{
          latitude: centerLat,
          longitude: centerLng,
          latitudeDelta: Math.max(latDelta, LATITUDE_DELTA),
          longitudeDelta: Math.max(lngDelta, LONGITUDE_DELTA),
        }}
      >
        {/* Marcador de origen (comercio) */}
        <Marker
          coordinate={origenCoords}
          title="Recoger en"
          description={pedido.comercio.nombre}
          pinColor="blue"
        />

        {/* Marcador de destino */}
        <Marker
          coordinate={destinoCoords}
          title="Entregar en"
          description={pedido.direccionDestino}
          pinColor="red"
        />

        {/* Ruta */}
        {routeCoordinates.length > 0 && (
          <Polyline
            coordinates={routeCoordinates}
            strokeColor="#667eea"
            strokeWidth={4}
          />
        )}
      </MapView>

      {/* Información de la ruta */}
      {routeInfo && (
        <View style={styles.routeInfoContainer}>
          <View style={styles.routeInfoItem}>
            <Text style={styles.routeInfoLabel}>📏 Distancia</Text>
            <Text style={styles.routeInfoValue}>{routeInfo.distance}</Text>
          </View>
          <View style={styles.routeInfoDivider} />
          <View style={styles.routeInfoItem}>
            <Text style={styles.routeInfoLabel}>⏱️ Tiempo</Text>
            <Text style={styles.routeInfoValue}>{routeInfo.duration}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    color: '#666',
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
    color: '#666',
    textAlign: 'center',
  },
  routeInfoContainer: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 15,
    flexDirection: 'row',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  routeInfoItem: {
    flex: 1,
    alignItems: 'center',
  },
  routeInfoDivider: {
    width: 1,
    backgroundColor: '#e0e0e0',
    marginHorizontal: 15,
  },
  routeInfoLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  routeInfoValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
});

