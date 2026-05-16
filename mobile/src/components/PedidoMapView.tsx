import React, { useEffect, useState, useMemo, useRef } from 'react';
import { View, StyleSheet, ActivityIndicator, Text, Dimensions } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT, Region } from 'react-native-maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { PedidoResponse, OrderStatus } from '../types/pedido';
import { Coordinates, geocodingService } from '../services/geocoding.service';
import { routeService, RouteCoordinate } from '../services/route.service';
import { ubicacionApi } from '../services/api.service';
import { coordinatesFromStored } from '../utils/coordinates';

interface PedidoMapViewProps {
  pedido: PedidoResponse;
  repartidorLocation?: Coordinates | null;
}

const { width, height } = Dimensions.get('window');
const ASPECT_RATIO = width / height;
const LATITUDE_DELTA = 0.02;
const LONGITUDE_DELTA = LATITUDE_DELTA * ASPECT_RATIO;

// Caché para evitar recálculos innecesarios (limitado a 50 entradas)
const routeCache = new Map<string, {
  route1: RouteCoordinate[];
  route2: RouteCoordinate[];
  info: any;
}>();

// Limpiar caché cuando exceda el límite
const MAX_CACHE_SIZE = 50;
const cleanCache = () => {
  if (routeCache.size > MAX_CACHE_SIZE) {
    // Eliminar las entradas más antiguas (primera mitad)
    const entriesToDelete = Math.floor(routeCache.size / 2);
    const keys = Array.from(routeCache.keys());
    for (let i = 0; i < entriesToDelete; i++) {
      routeCache.delete(keys[i]);
    }
  }
};

export default function PedidoMapView({ pedido, repartidorLocation }: PedidoMapViewProps) {
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [repartidorCoords, setRepartidorCoords] = useState<Coordinates | null>(repartidorLocation || null);
  const [comercioCoords, setComercioCoords] = useState<Coordinates | null>(null);
  const [destinoCoords, setDestinoCoords] = useState<Coordinates | null>(null);
  const [route1Coordinates, setRoute1Coordinates] = useState<RouteCoordinate[]>([]);
  const [route2Coordinates, setRoute2Coordinates] = useState<RouteCoordinate[]>([]);
  const [routeInfo, setRouteInfo] = useState<{ 
    distance1?: string; 
    duration1?: string;
    distance2?: string; 
    duration2?: string;
    totalDistance?: string;
    totalDuration?: string;
  } | null>(null);
  
  // Ref para evitar recálculos innecesarios
  const loadingRef = React.useRef(false);
  const pedidoIdRef = React.useRef<number | null>(null);

  // Resetear todo cuando cambia el pedido
  useEffect(() => {
    if (pedidoIdRef.current !== pedido.id) {
      pedidoIdRef.current = pedido.id;
      // Resetear todo el estado
      setComercioCoords(null);
      setDestinoCoords(null);
      setRoute1Coordinates([]);
      setRoute2Coordinates([]);
      setRouteInfo(null);
      setError(null);
      setLoadingRoutes(false);
      loadingRef.current = false;
    }
    
    if (repartidorLocation) {
      setRepartidorCoords(repartidorLocation);
    }
  }, [pedido.id, repartidorLocation]);

  // Cargar coordenadas y rutas en paralelo; prioriza lat/lon guardadas en API.
  useEffect(() => {
    let isMounted = true;
    let cancelled = false;
    
    const cargarTodo = async () => {
      // Esperar un tick para asegurar que el reset del estado anterior se complete
      await new Promise(resolve => setTimeout(resolve, 0));
      
      if (!isMounted || cancelled || loadingRef.current) return;
      
      loadingRef.current = true;
      
      try {
        setError(null);
        setLoadingRoutes(true);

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
          setLoadingRoutes(false);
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
        
        // Calcular rutas inmediatamente después con las coordenadas obtenidas
        await calcularRutas(comercio, destino);
        loadingRef.current = false;
      } catch (error) {
        console.error('Error cargando coordenadas:', error);
        if (isMounted && !cancelled) {
          setError('Error cargando el mapa');
          setLoadingRoutes(false);
        }
        loadingRef.current = false;
      }
    };
    
    const calcularRutas = async (comercio: Coordinates, destino: Coordinates) => {
      if (!isMounted || cancelled) return;
      
      const currentRepartidorCoords = repartidorLocation || repartidorCoords;
      const cacheKey = `${pedido.id}-${pedido.status}-${repartidorLocation?.latitude}-${repartidorLocation?.longitude}`;
      
      // Verificar caché
      if (routeCache.has(cacheKey)) {
        const cached = routeCache.get(cacheKey)!;
        if (isMounted && !cancelled) {
          setRoute1Coordinates(cached.route1);
          setRoute2Coordinates(cached.route2);
          setRouteInfo(cached.info);
          setLoadingRoutes(false);
        }
        return;
      }
      
      await cargarMapaYRuta(cacheKey, comercio, destino);
    };
    
    cargarTodo();
    
    return () => {
      cancelled = true;
      isMounted = false;
      loadingRef.current = false;
    };
  }, [pedido.id, pedido.status, pedido.business.latitude, pedido.business.longitude, pedido.destination_latitude, pedido.destination_longitude, repartidorLocation?.latitude, repartidorLocation?.longitude]);

  const cargarMapaYRuta = async (cacheKey?: string, comercio?: Coordinates, destino?: Coordinates) => {
    try {
      // Usar coordenadas pasadas como parámetro o las del estado
      const comercioFinal = comercio || comercioCoords;
      const destinoFinal = destino || destinoCoords;
      
      if (!comercioFinal || !destinoFinal) {
        console.warn('⚠️ Intentando calcular ruta sin coordenadas');
        return;
      }

      // Calcular rutas según el estado del pedido
      const currentRepartidorCoords = repartidorLocation || repartidorCoords;
      
      let route1: RouteCoordinate[] = [];
      let route2: RouteCoordinate[] = [];
      let info: any = null;
      
      if (pedido.status === OrderStatus.ASSIGNED && currentRepartidorCoords) {
        // Estado ASIGNADO: Mostrar dos rutas
        try {
          const route1Data = await routeService.calculateRoute(currentRepartidorCoords, comercioFinal);
          const route2Data = await routeService.calculateRoute(comercioFinal, destinoFinal);
          
          route1 = route1Data.coordinates;
          route2 = route2Data.coordinates;

          const totalDistance = route1Data.distance + route2Data.distance;
          const totalDuration = route1Data.duration + route2Data.duration;

          info = {
            distance1: routeService.formatDistance(route1Data.distance),
            duration1: routeService.formatDuration(route1Data.duration),
            distance2: routeService.formatDistance(route2Data.distance),
            duration2: routeService.formatDuration(route2Data.duration),
            totalDistance: routeService.formatDistance(totalDistance),
            totalDuration: routeService.formatDuration(totalDuration),
          };
        } catch (routeError) {
          console.error('Error calculando rutas:', routeError);
          // Fallback: ruta comercio → destino
          try {
            const route = await routeService.calculateRoute(comercioFinal, destinoFinal);
            route1 = route.coordinates;
            route2 = [];
            info = {
              totalDistance: routeService.formatDistance(route.distance),
              totalDuration: routeService.formatDuration(route.duration),
            };
          } catch (fallbackError) {
            console.error('Error en ruta de respaldo:', fallbackError);
          }
        }
      } else if (pedido.status === OrderStatus.IN_TRAVEL && currentRepartidorCoords) {
        // Estado EN_CAMINO: Mostrar una ruta directa
        try {
          const route = await routeService.calculateRoute(currentRepartidorCoords, destinoFinal);
          route1 = route.coordinates;
          route2 = [];
          info = {
            totalDistance: routeService.formatDistance(route.distance),
            totalDuration: routeService.formatDuration(route.duration),
          };
        } catch (routeError) {
          console.error('Error calculando ruta:', routeError);
        }
      } else {
        // Si no hay ubicación del repartidor, mostrar ruta comercio → destino
        try {
          const route = await routeService.calculateRoute(comercioFinal, destinoFinal);
          route1 = route.coordinates;
          route2 = [];
          info = {
            totalDistance: routeService.formatDistance(route.distance),
            totalDuration: routeService.formatDuration(route.duration),
          };
        } catch (routeError) {
          console.error('Error calculando ruta:', routeError);
        }
      }

      // Guardar en caché si se proporcionó la clave
      if (cacheKey && route1.length > 0) {
        routeCache.set(cacheKey, { route1, route2, info });
        cleanCache(); // Limpiar caché si es necesario
      }

      // Validar coordenadas antes de actualizar
      const validRoute1 = route1.filter(coord => 
        typeof coord.latitude === 'number' && 
        typeof coord.longitude === 'number' &&
        !isNaN(coord.latitude) && 
        !isNaN(coord.longitude) &&
        coord.latitude >= -90 && coord.latitude <= 90 &&
        coord.longitude >= -180 && coord.longitude <= 180
      );
      
      const validRoute2 = route2.filter(coord => 
        typeof coord.latitude === 'number' && 
        typeof coord.longitude === 'number' &&
        !isNaN(coord.latitude) && 
        !isNaN(coord.longitude) &&
        coord.latitude >= -90 && coord.latitude <= 90 &&
        coord.longitude >= -180 && coord.longitude <= 180
      );

      console.log(`🗺️ Rutas calculadas - Ruta1: ${validRoute1.length} puntos, Ruta2: ${validRoute2.length} puntos`);

      // Actualizar estado
      setRoute1Coordinates(validRoute1);
      setRoute2Coordinates(validRoute2);
      setRouteInfo(info);
      setLoadingRoutes(false);
    } catch (error) {
      console.error('Error cargando ruta:', error);
      setError('Error calculando la ruta');
      setLoadingRoutes(false);
    }
  };

  // Calcular región para mostrar todos los puntos relevantes
  // IMPORTANTE: Todos los hooks deben estar antes de cualquier return condicional
  const currentRepartidorCoords = repartidorLocation || repartidorCoords;
  
  const mapRegion: Region = useMemo(() => {
    // Si no hay coordenadas todavía, usar coordenadas por defecto (centro de la ciudad)
    // Esto permite que el mapa se renderice inmediatamente
    if (!comercioCoords || !destinoCoords) {
      // Coordenadas aproximadas del centro (puedes ajustar según tu ubicación)
      return {
        latitude: -34.6037, // Buenos Aires por defecto
        longitude: -58.3816,
        latitudeDelta: LATITUDE_DELTA * 5,
        longitudeDelta: LONGITUDE_DELTA * 5,
      };
    }
    
    const allPoints: Coordinates[] = [comercioCoords, destinoCoords];
    if (currentRepartidorCoords) {
      allPoints.push(currentRepartidorCoords);
    }

    const minLat = Math.min(...allPoints.map(p => p.latitude));
    const maxLat = Math.max(...allPoints.map(p => p.latitude));
    const minLng = Math.min(...allPoints.map(p => p.longitude));
    const maxLng = Math.max(...allPoints.map(p => p.longitude));

    const centerLat = (minLat + maxLat) / 2;
    const centerLng = (minLng + maxLng) / 2;
    const latDelta = Math.max((maxLat - minLat) * 1.5, LATITUDE_DELTA);
    const lngDelta = Math.max((maxLng - minLng) * 1.5, LONGITUDE_DELTA);

    return {
      latitude: centerLat,
      longitude: centerLng,
      latitudeDelta: latDelta,
      longitudeDelta: lngDelta,
    };
  }, [comercioCoords, destinoCoords, currentRepartidorCoords]);

  // Verificar que las coordenadas de las rutas sean válidas
  const validRoute1 = useMemo(() => {
    const valid = route1Coordinates.filter(coord => 
      typeof coord.latitude === 'number' && 
      typeof coord.longitude === 'number' &&
      !isNaN(coord.latitude) && 
      !isNaN(coord.longitude) &&
      coord.latitude >= -90 && coord.latitude <= 90 &&
      coord.longitude >= -180 && coord.longitude <= 180
    );
    if (valid.length > 0) {
      console.log(`✅ Ruta 1 válida: ${valid.length} puntos, primer punto:`, valid[0]);
    }
    return valid;
  }, [route1Coordinates]);
  
  const validRoute2 = useMemo(() => {
    const valid = route2Coordinates.filter(coord => 
      typeof coord.latitude === 'number' && 
      typeof coord.longitude === 'number' &&
      !isNaN(coord.latitude) && 
      !isNaN(coord.longitude) &&
      coord.latitude >= -90 && coord.latitude <= 90 &&
      coord.longitude >= -180 && coord.longitude <= 180
    );
    if (valid.length > 0) {
      console.log(`✅ Ruta 2 válida: ${valid.length} puntos, primer punto:`, valid[0]);
    }
    return valid;
  }, [route2Coordinates]);

  // Ahora sí, los returns condicionales después de todos los hooks
  // Renderizar el mapa inmediatamente, incluso sin coordenadas (usará valores por defecto)
  // Solo mostrar error si hay un error real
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
        provider={PROVIDER_DEFAULT}
        style={routeInfo ? styles.mapWithInfo : styles.map}
        region={mapRegion}
        key={`map-${pedido.id}-${route1Coordinates.length}-${route2Coordinates.length}`}
      >
        {/* Marcador del repartidor (ubicación actual) */}
        {currentRepartidorCoords && (
          <Marker
            coordinate={currentRepartidorCoords}
            title="Tu ubicación"
            description="Repartidor"
            pinColor="#8b5cf6"
          />
        )}

        {/* Marcador del comercio */}
        {comercioCoords && (
          <Marker
            coordinate={comercioCoords}
            title="Recoger en"
            description={pedido.business.name}
            pinColor="#3b82f6"
          />
        )}

        {/* Marcador del destino */}
        {destinoCoords && (
          <Marker
            coordinate={destinoCoords}
            title="Entregar en"
            description={pedido.destination_address}
            pinColor="#10b981"
          />
        )}

        {/* Ruta 1: Repartidor → Comercio (ASIGNADO) o Repartidor → Destino (EN_CAMINO) */}
        {validRoute1.length >= 2 && (
          <Polyline
            key={`route1-${pedido.id}-${validRoute1.length}`}
            coordinates={validRoute1}
            strokeColor={pedido.status === OrderStatus.ASSIGNED ? "#3b82f6" : "#8b5cf6"}
            strokeWidth={6}
            lineDashPattern={pedido.status === OrderStatus.ASSIGNED ? [5, 5] : undefined}
            lineCap="round"
            lineJoin="round"
            tappable={false}
            zIndex={1}
          />
        )}

        {/* Ruta 2: Comercio → Destino (solo cuando está ASIGNADO) */}
        {validRoute2.length >= 2 && (
          <Polyline
            key={`route2-${pedido.id}-${validRoute2.length}`}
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

      {/* Información de la ruta - Flotante arriba del mapa */}
      {routeInfo && (
        <View style={styles.routeInfoCardTop}>
          {pedido.status === OrderStatus.ASSIGNED && routeInfo.distance1 && routeInfo.distance2 ? (
            // Estado ASIGNADO: Mostrar información de ambas rutas
            <>
              <View style={styles.routeInfoRow}>
                <View style={styles.routeInfoItem}>
                  <View style={styles.iconContainer}>
                    <MaterialCommunityIcons name="map-marker-distance" size={18} color="#3b82f6" />
                  </View>
                  <View>
                    <Text style={styles.routeInfoLabel}>Al Comercio</Text>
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
                    <Text style={styles.routeInfoLabel}>Al Destino</Text>
                    <Text style={styles.routeInfoValue}>{routeInfo.distance2}</Text>
                    <Text style={styles.routeInfoSubValue}>{routeInfo.duration2}</Text>
                  </View>
                </View>
              </View>
              
              {routeInfo.totalDistance && (
                <View style={styles.totalRouteInfo}>
                  <Text style={styles.totalRouteLabel}>Total: {routeInfo.totalDistance} • {routeInfo.totalDuration}</Text>
                </View>
              )}
            </>
          ) : (
            // Estado EN_CAMINO o sin ubicación: Mostrar información total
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
                  <Text style={styles.routeInfoLabel}>Tiempo Est.</Text>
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  mapWithInfo: {
    flex: 1,
    paddingTop: 80,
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
    color: '#6b7280',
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
  routeInfoCardTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: 'white',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 6,
    zIndex: 10,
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

