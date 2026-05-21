import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Modal,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { PedidoResponse, OrderStatus, pedidoAmount, BusinessInfo } from '../types/pedido';
import { pedidosApi } from '../services/api.service';
import { repartidorApi } from '../services/repartidor.service';
import { useAuth } from '../contexts/AuthContext';
import {
  useDeliverySync,
  useDeliveryRealtimeStatus,
} from '../contexts/DeliverySyncContext';
import { usePushNavigation } from '../contexts/PushNavigationContext';
import { riderCashAmount, riderCashLimit } from '../types/repartidor';
import { paymentApi } from '../services/payment.service';
import PedidoMapView from '../components/PedidoMapView';
import ModalLiquidarEfectivo from '../components/ModalLiquidarEfectivo';
import { locationService } from '../services/location.service';
import { Coordinates } from '../services/geocoding.service';

export default function PedidosScreen() {
  const router = useRouter();
  const { repartidor, cerrarSesion, recargarRepartidor } = useAuth();
  const { pendingIntent, consumeIntent } = usePushNavigation();
  const enPool = repartidor?.pool_id != null;
  const recargarRepartidorRef = useRef(recargarRepartidor);
  const lastLocationSyncRef = useRef(0);
  const repartidorIdRef = useRef<number | null>(null);
  const [pedidos, setPedidos] = useState<PedidoResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const realtimeStatus = useDeliveryRealtimeStatus();
  const connected = realtimeStatus === 'connected';
  const [mostrarMapa, setMostrarMapa] = useState(false);
  const [pedidoSeleccionado, setPedidoSeleccionado] = useState<PedidoResponse | null>(null);
  const [mostrarModalEfectivo, setMostrarModalEfectivo] = useState(false);
  const [comerciosLiquidacion, setComerciosLiquidacion] = useState<BusinessInfo[]>([]);
  const [repartidorLocation, setRepartidorLocation] = useState<Coordinates | null>(null);
  const locationSubscriptionRef = useRef<any>(null);

  // Mantener la referencia actualizada de recargarRepartidor
  useEffect(() => {
    recargarRepartidorRef.current = recargarRepartidor;
  }, [recargarRepartidor]);

  useEffect(() => {
    repartidorIdRef.current = repartidor?.id ?? null;
  }, [repartidor?.id]);

  // Iniciar seguimiento de ubicación cuando se monta el componente
  useEffect(() => {
    let mounted = true;

    const iniciarSeguimientoUbicacion = async () => {
      if (!mounted) return;

      try {
        console.log('📍 Iniciando seguimiento de ubicación del repartidor...');
        
        // Obtener ubicación inicial
        const ubicacionInicial = await locationService.getCurrentLocation();
        if (mounted && ubicacionInicial) {
          setRepartidorLocation(ubicacionInicial);
          const riderId = repartidorIdRef.current;
          if (riderId) {
            void repartidorApi
              .actualizarUbicacion(riderId, ubicacionInicial.latitude, ubicacionInicial.longitude)
              .catch((err) => console.warn('No se pudo sincronizar ubicación inicial:', err));
          }
        }

        // Iniciar seguimiento continuo
        const subscription = await locationService.watchPosition((coords) => {
          if (mounted) {
            setRepartidorLocation(coords);
            const now = Date.now();
            const riderId = repartidorIdRef.current;
            if (riderId && now - lastLocationSyncRef.current >= 15000) {
              lastLocationSyncRef.current = now;
              void repartidorApi
                .actualizarUbicacion(riderId, coords.latitude, coords.longitude)
                .catch((err) => console.warn('No se pudo sincronizar ubicación:', err));
            }
          }
        });

        if (subscription) {
          locationSubscriptionRef.current = subscription;
          console.log('📍 Seguimiento de ubicación activo');
        }
      } catch (error) {
        console.error('Error iniciando seguimiento de ubicación:', error);
      }
    };

    iniciarSeguimientoUbicacion();

    return () => {
      mounted = false;
      // Detener seguimiento al desmontar
      if (locationSubscriptionRef.current) {
        console.log('📍 Deteniendo seguimiento de ubicación...');
        locationSubscriptionRef.current.remove();
        locationSubscriptionRef.current = null;
      }
    };
  }, [repartidor?.id]);

  const riderId = repartidor?.id;

  const cargarPedidos = useCallback(
    async (opts?: { silent?: boolean; refresh?: boolean }): Promise<PedidoResponse[]> => {
      if (riderId == null) return [];

      const silent = opts?.silent ?? false;
      const refresh = opts?.refresh ?? false;

      try {
        if (!silent) {
          if (refresh) {
            setRefreshing(true);
          } else {
            setLoading(true);
          }
        }
        const activos = await pedidosApi.obtenerActivosPorRepartidor(riderId);
        setPedidos(activos);
        return activos;
      } catch (error) {
        console.error('Error al cargar pedidos:', error);
        return [];
      } finally {
        if (!silent) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [riderId]
  );

  useEffect(() => {
    if (riderId == null) return;
    void recargarRepartidorRef.current().catch((err) =>
      console.error('Error cargando saldo de efectivo:', err)
    );
    void cargarPedidos();
  }, [riderId, cargarPedidos]);

  useDeliverySync({
    onOrdersChange: () => {
      void cargarPedidos({ silent: true });
    },
    onRiderProfileChange: () => {
      void recargarRepartidorRef.current().catch((err) =>
        console.error('Error recargando repartidor tras realtime:', err)
      );
    },
  });

  const loadComerciosLiquidacion = useCallback(
    async (orders: PedidoResponse[] = pedidos) => {
      if (!repartidor) return;
      const list = await paymentApi.fetchSettlementBusinesses(repartidor.id, orders);
      setComerciosLiquidacion(list);
    },
    [repartidor, pedidos]
  );

  useEffect(() => {
    if (repartidor) {
      void loadComerciosLiquidacion();
    }
  }, [repartidor, pedidos, loadComerciosLiquidacion]);

  useEffect(() => {
    if (!pendingIntent || !repartidor) return;

    const intent = consumeIntent();
    if (!intent) return;

    if (intent.type === 'SHIFT') {
      router.push('/mis-turnos');
      return;
    }

    if (intent.type === 'ORDER_ASSIGNED') {
      void (async () => {
        try {
          const activos = await cargarPedidos({ silent: true });
          const pedido =
            activos.find((p) => p.id === intent.orderId) ??
            (await pedidosApi.obtenerPorId(intent.orderId));
          setPedidoSeleccionado(pedido);
          setMostrarMapa(true);
        } catch (e) {
          console.error('No se pudo abrir pedido desde push:', e);
        }
      })();
    }
  }, [pendingIntent, repartidor, consumeIntent, router]);

  const iniciarEntrega = async (pedidoId: number) => {
    if (!repartidor) return;
    
    try {
      const pedidoActualizado = await pedidosApi.actualizarEstado(
        pedidoId,
        OrderStatus.IN_TRAVEL
      );
      
      // Actualizar el pedido en la lista
      setPedidos((prev) =>
        prev.map((p) => (p.id === pedidoId ? pedidoActualizado : p))
      );
      
      // Si el modal está abierto y es el mismo pedido, actualizar el pedido seleccionado
      // La ubicación se actualiza automáticamente desde el seguimiento continuo
      if (mostrarMapa && pedidoSeleccionado?.id === pedidoId) {
        setPedidoSeleccionado(pedidoActualizado);
      }
    } catch (error) {
      console.error('Error al iniciar entrega:', error);
    }
  };

  const reportarIncidencia = (pedidoId: number) => {
    const opciones = [
      { code: 'CLIENT_ABSENT', label: 'Cliente ausente' },
      { code: 'WRONG_ADDRESS', label: 'Dirección incorrecta' },
      { code: 'MERCHANT_CLOSED', label: 'Comercio cerrado' },
      { code: 'ORDER_DAMAGED', label: 'Pedido dañado' },
      { code: 'RIDER_EMERGENCY', label: 'Emergencia del rider' },
    ];
    Alert.alert(
      'Reportar incidencia',
      'Seleccioná el motivo. El pedido se cancelará sin penalización.',
      [
        ...opciones.map((o) => ({
          text: o.label,
          onPress: () => {
            void (async () => {
              try {
                await pedidosApi.reportarIncidencia(pedidoId, o.code);
                await cargarPedidos({ silent: true });
                if (pedidoSeleccionado?.id === pedidoId) {
                  setMostrarMapa(false);
                  setPedidoSeleccionado(null);
                }
              } catch (e) {
                Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo reportar la incidencia');
              }
            })();
          },
        })),
        { text: 'Cancelar', style: 'cancel' },
      ]
    );
  };

  const completarEntrega = async (pedidoId: number) => {
    if (!repartidor) return;
    
    Alert.alert(
      'Confirmar entrega',
      '¿Confirmas que el pedido fue entregado?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar',
          onPress: async () => {
            try {
              const pedidoEntregado = await pedidosApi.actualizarEstado(
                pedidoId,
                OrderStatus.DELIVERED
              );
              console.log('📦 Pedido entregado:', pedidoEntregado);
              
              // Recargar el repartidor para actualizar el efectivo en la UI
              console.log('🔄 Recargando repartidor después de entrega...');
              await recargarRepartidor();
              
              // Actualizar el pedido en la lista
              setPedidos((prev) =>
                prev.filter((p) => p.id !== pedidoId)
              );
              
              // Si el modal está abierto y es el mismo pedido, cerrarlo
              if (mostrarMapa && pedidoSeleccionado?.id === pedidoId) {
                setMostrarMapa(false);
                setPedidoSeleccionado(null);
                setRepartidorLocation(null);
              }
            } catch (error) {
              console.error('Error al completar entrega:', error);
            }
          },
        },
      ]
    );
  };

  const handleCerrarSesion = () => {
    Alert.alert(
      'Cerrar sesión',
      '¿Querés salir de tu cuenta?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Salir',
          style: 'destructive',
          onPress: () => {
            void cerrarSesion();
          },
        },
      ]
    );
  };

  const handleLiquidarEfectivo = () => {
    void loadComerciosLiquidacion().finally(() => setMostrarModalEfectivo(true));
  };

  const verMapa = async (pedido: PedidoResponse) => {
    setPedidoSeleccionado(pedido);
    
    // Abrir el modal inmediatamente
    // La ubicación ya está disponible desde el seguimiento continuo
    setMostrarMapa(true);
    
    // Si por alguna razón no hay ubicación, intentar obtenerla
    if (!repartidorLocation) {
      locationService.getCurrentLocation()
        .then((location) => {
          setRepartidorLocation(location);
        })
        .catch((error) => {
          console.error('Error obteniendo ubicación:', error);
        });
    }
  };

  const cerrarMapa = () => {
    setMostrarMapa(false);
    setPedidoSeleccionado(null);
    // No limpiar la ubicación, mantenerla para la próxima apertura
  };

  const getEstadoColor = (estado: string) => {
    const colores: Record<string, string> = {
      PENDING: '#eab308',
      READY: '#3b82f6',
      ASSIGNED: '#f59e0b',
      IN_TRAVEL: '#8b5cf6',
      DELIVERED: '#10b981',
      CANCELLED: '#ef4444',
    };
    return colores[estado] || '#666';
  };

  const getEstadoBorderColor = (estado: string) => {
    const colores: Record<string, string> = {
      PENDING: '#fef08a',
      READY: '#bfdbfe',
      ASSIGNED: '#fde68a',
      IN_TRAVEL: '#ddd6fe',
      DELIVERED: '#d1fae5',
      CANCELLED: '#fecaca',
    };
    return colores[estado] || '#e5e7eb';
  };

  const getEstadoTexto = (estado: string) => {
    const textos: Record<string, string> = {
      PENDING: 'En preparación',
      READY: 'Listo',
      ASSIGNED: 'Aceptado',
      IN_TRAVEL: 'En Camino',
      DELIVERED: 'Entregado',
      CANCELLED: 'Cancelado',
    };
    return textos[estado] || estado;
  };

  const renderPedido = ({ item }: { item: PedidoResponse }) => (
    <View style={[styles.pedidoCard, { borderColor: getEstadoBorderColor(item.status) }]}>
      {/* Header del pedido */}
      <View style={styles.pedidoHeader}>
        <View>
          <Text style={styles.comercioNombre}>{item.business.name}</Text>
          <Text style={styles.pedidoId}>Pedido #{item.id}</Text>
        </View>
        <View
          style={[
            styles.estadoBadge,
            { backgroundColor: getEstadoColor(item.status) },
          ]}
        >
          <Text style={styles.estadoText}>{getEstadoTexto(item.status)}</Text>
        </View>
      </View>

      {/* Descripción */}
      <Text style={styles.descripcion}>{item.description}</Text>

      {/* Destino */}
      <View style={styles.infoRow}>
        <Ionicons name="location" size={16} color="#6b7280" />
        <Text style={styles.infoText} numberOfLines={2}>{item.destination_address}</Text>
      </View>

      {/* Cliente (si existe en notas) */}
      {item.notes && (
        <View style={styles.infoRow}>
          <Ionicons name="person" size={16} color="#6b7280" />
          <Text style={styles.infoText}>{item.notes}</Text>
        </View>
      )}

      {/* Detalles en fila */}
      <View style={styles.detallesRow}>
        <View style={styles.detalleItem}>
          <MaterialCommunityIcons name="cash" size={16} color="#10b981" />
          <Text style={styles.detalleText}>${pedidoAmount(item).toFixed(2)}</Text>
        </View>
        <View style={styles.detalleItem}>
          <Ionicons name="storefront" size={16} color="#6b7280" />
          <Text style={styles.detalleText} numberOfLines={1}>{item.business.name}</Text>
        </View>
      </View>

      {/* Botones de acción */}
      {item.status === OrderStatus.ASSIGNED && (
        <View style={styles.accionesContainer}>
          <TouchableOpacity
            style={styles.mapaBtnSecondary}
            onPress={() => verMapa(item)}
          >
            <Text style={styles.mapaBtnSecondaryText}>Ver Ruta</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iniciarBtn}
            onPress={() => iniciarEntrega(item.id)}
          >
            <Text style={styles.iniciarBtnText}>Iniciar Entrega</Text>
          </TouchableOpacity>
        </View>
      )}

      {(item.status === OrderStatus.IN_TRAVEL || item.status === OrderStatus.ASSIGNED) && (
        <TouchableOpacity
          style={styles.incidenciaBtn}
          onPress={() => reportarIncidencia(item.id)}
        >
          <Text style={styles.incidenciaBtnText}>Reportar incidencia</Text>
        </TouchableOpacity>
      )}

      {item.status === OrderStatus.IN_TRAVEL && (
        <View style={styles.accionesWrapper}>
          <View style={styles.accionesContainer}>
            <TouchableOpacity
              style={styles.mapaBtnSecondary}
              onPress={() => verMapa(item)}
            >
              <Text style={styles.mapaBtnSecondaryText}>Ver Ruta</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.completarBtn}
              onPress={() => completarEntrega(item.id)}
            >
              <Text style={styles.completarBtnText}>Marcar como Entregado</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        {/* Título y estado de conexión */}
        <View style={styles.headerTop}>
          <View style={styles.headerLeft}>
            <Text style={styles.welcomeText}>Bienvenido,</Text>
            <Text style={styles.courierName}>
              {repartidor?.first_name} {repartidor?.surname}
            </Text>
          </View>
          
          <View style={styles.headerRight}>
            <View style={styles.connectionIndicator}>
              <Ionicons 
                name={connected ? "wifi" : "wifi-outline"} 
                size={24} 
                color={connected ? "#10b981" : "#ef4444"} 
              />
            </View>
          </View>
        </View>

        {/* Efectivo en mano */}
        <View style={styles.cashBalanceCard}>
          <View style={styles.cashIconContainer}>
            <MaterialCommunityIcons name="wallet" size={24} color="#3b82f6" />
          </View>
          <View style={styles.cashInfo}>
            <Text style={styles.cashLabel}>Efectivo en Mano</Text>
            <Text style={styles.cashAmount}>
              ${riderCashAmount(repartidor).toFixed(2)} / ${riderCashLimit(repartidor).toFixed(2)}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.updateCashBtn}
            onPress={handleLiquidarEfectivo}
          >
            <Text style={styles.updateCashBtnText}>Liquidar</Text>
          </TouchableOpacity>
        </View>

        {!enPool && (
          <View style={styles.poolBanner}>
            <Ionicons name="information-circle-outline" size={18} color="#b45309" />
            <Text style={styles.poolBannerText}>
              Unite a un pool con el link de invitación para recibir pedidos automáticamente.
            </Text>
          </View>
        )}

        {enPool && (
          <View style={styles.turnosRow}>
            <TouchableOpacity
              style={styles.turnosBtn}
              onPress={() => router.push('/mis-turnos')}
            >
              <MaterialCommunityIcons name="calendar-clock" size={18} color="#667eea" />
              <Text style={styles.turnosBtnText}>Mis turnos</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.turnosBtn}
              onPress={() => router.push('/datos-cobro')}
            >
              <MaterialCommunityIcons name="bank" size={18} color="#667eea" />
              <Text style={styles.turnosBtnText}>CBU / cobro</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Info del vehículo y cerrar sesión */}
        <View style={styles.vehicleRow}>
          <View style={styles.vehicleInfo}>
            <MaterialCommunityIcons name="motorbike" size={16} color="#6b7280" />
            <Text style={styles.vehicleText}>
              {repartidor?.type || 'Vehículo'}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.changeButton}
            onPress={handleCerrarSesion}
          >
            <Text style={styles.changeButtonText}>Cerrar sesión</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Título de sección de pedidos */}
      <View style={styles.ordersHeader}>
        <Text style={styles.ordersTitle}>Pedidos</Text>
        <TouchableOpacity
          style={styles.refreshButton}
          onPress={() => void cargarPedidos({ refresh: true })}
        >
          <Ionicons name="refresh" size={16} color="#6b7280" />
          <Text style={styles.refreshText}>Refrescar</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={pedidos}
        renderItem={renderPedido}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void cargarPedidos({ refresh: true })}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>
              No hay pedidos activos
            </Text>
            <Text style={styles.emptySubtext}>
              {enPool
                ? 'Reservá un turno y hacé check-in para recibir asignaciones automáticas'
                : 'Unite a un pool con tu link de invitación'}
            </Text>
          </View>
        }
      />

      {/* Modal del Mapa */}
      <Modal
        visible={mostrarMapa}
        animationType="slide"
        onRequestClose={cerrarMapa}
      >
        <SafeAreaView style={styles.modalContainer} edges={['top']}>
          {/* Header del Modal */}
          <View style={styles.modalHeader}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={cerrarMapa}
            >
              <Ionicons name="arrow-back" size={24} color="#4b5563" />
            </TouchableOpacity>
            <View style={styles.modalHeaderInfo}>
              <Text style={styles.modalTitle}>Detalles de Ruta</Text>
            </View>
          </View>

          {pedidoSeleccionado && (
            <>
              {/* Badge de estado del pedido */}
              <View style={styles.statusBadgeContainer}>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusBadgeTitle}>
                    {pedidoSeleccionado.business.name}
                  </Text>
                  <Text style={styles.statusBadgeSubtitle}>
                    Pedido #{pedidoSeleccionado.id}
                  </Text>
                </View>
                <View 
                  style={[
                    styles.statusIndicator,
                    { backgroundColor: getEstadoColor(pedidoSeleccionado.status) }
                  ]}
                >
                  <Text style={styles.statusIndicatorText}>
                    {getEstadoTexto(pedidoSeleccionado.status)}
                  </Text>
                </View>
              </View>

              {/* Mapa */}
              <View style={styles.mapContainer}>
                <PedidoMapView 
                  key={`map-${pedidoSeleccionado.id}-${mostrarMapa}`}
                  pedido={pedidoSeleccionado} 
                  repartidorLocation={repartidorLocation}
                />
              </View>

              {/* Detalles de ubicaciones */}
              <ScrollView style={styles.locationDetails}>
                <View style={styles.locationSection}>
                  <Text style={styles.locationSectionTitle}>Ubicación de Recogida</Text>
                  <View style={styles.locationCard}>
                    <View style={styles.locationIconContainer}>
                      <View style={[styles.locationIconCircle, { backgroundColor: '#dbeafe' }]}>
                        <Ionicons name="location" size={20} color="#3b82f6" />
                      </View>
                    </View>
                    <View style={styles.locationInfo}>
                      <Text style={styles.locationName}>
                        {pedidoSeleccionado.business.name}
                      </Text>
                      <Text style={styles.locationAddress}>
                        {pedidoSeleccionado.business.address}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.locationSection}>
                  <Text style={styles.locationSectionTitle}>Ubicación de Entrega</Text>
                  <View style={styles.locationCard}>
                    <View style={styles.locationIconContainer}>
                      <View style={[styles.locationIconCircle, { backgroundColor: '#d1fae5' }]}>
                        <Ionicons name="location" size={20} color="#10b981" />
                      </View>
                    </View>
                    <View style={styles.locationInfo}>
                      <Text style={styles.locationName}>Cliente</Text>
                      <Text style={styles.locationAddress}>
                        {pedidoSeleccionado.destination_address}
                      </Text>
                      {pedidoSeleccionado.notes && (
                        <View style={styles.locationNotesContainer}>
                          <Ionicons name="chatbubble-outline" size={12} color="#9ca3af" />
                          <Text style={styles.locationNotes}>
                            {pedidoSeleccionado.notes}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                {/* Resumen del pedido */}
                <View style={styles.orderSummary}>
                  <Text style={styles.orderSummaryTitle}>Resumen del Pedido</Text>
                  <View style={styles.orderSummaryContent}>
                    <Text style={styles.orderDescription}>
                      {pedidoSeleccionado.description}
                    </Text>
                    <View style={styles.orderAmount}>
                      <Text style={styles.orderAmountLabel}>Total</Text>
                      <Text style={styles.orderAmountValue}>
                        ${pedidoAmount(pedidoSeleccionado).toFixed(2)}
                      </Text>
                    </View>
                  </View>
                </View>
              </ScrollView>

              {/* Botones de acción */}
              <View style={styles.modalActions}>
                {pedidoSeleccionado.status === OrderStatus.ASSIGNED && (
                  <TouchableOpacity
                    style={styles.actionButtonPrimary}
                    onPress={() => {
                      iniciarEntrega(pedidoSeleccionado.id);
                      // No cerrar el modal, se actualizará automáticamente
                    }}
                  >
                    <Text style={styles.actionButtonText}>
                      Iniciar Entrega
                    </Text>
                  </TouchableOpacity>
                )}

                {pedidoSeleccionado.status === OrderStatus.IN_TRAVEL && (
                  <TouchableOpacity
                    style={styles.actionButtonSuccess}
                    onPress={() => {
                      completarEntrega(pedidoSeleccionado.id);
                    }}
                  >
                    <Text style={styles.actionButtonText}>
                      Marcar como Entregado
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </>
          )}
        </SafeAreaView>
      </Modal>

      {/* Modal para Actualizar Efectivo */}
      <ModalLiquidarEfectivo
        visible={mostrarModalEfectivo}
        repartidor={repartidor}
        businesses={comerciosLiquidacion}
        onClose={() => setMostrarModalEfectivo(false)}
        onLiquidado={recargarRepartidor}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: 'white',
    paddingTop: 16,
    paddingBottom: 16,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerLeft: {
    flex: 1,
  },
  welcomeText: {
    fontSize: 18,
    fontWeight: '400',
    color: '#2c3e50',
  },
  courierName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#3b82f6',
  },
  headerRight: {
    alignItems: 'center',
  },
  connectionIndicator: {
    padding: 4,
  },
  connectionIcon: {
    fontSize: 24,
  },
  cashBalanceCard: {
    flexDirection: 'row',
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  cashIconContainer: {
    backgroundColor: '#dbeafe',
    padding: 8,
    borderRadius: 8,
    marginRight: 12,
  },
  cashInfo: {
    flex: 1,
  },
  cashLabel: {
    fontSize: 12,
    color: '#6b7280',
  },
  cashAmount: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  updateCashBtn: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  updateCashBtnText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  turnosRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  turnosBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#eef2ff',
    borderRadius: 8,
  },
  turnosBtnText: {
    color: '#667eea',
    fontSize: 14,
    fontWeight: '600',
  },
  poolBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#fffbeb',
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  poolBannerText: {
    flex: 1,
    fontSize: 13,
    color: '#92400e',
    lineHeight: 18,
  },
  vehicleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  vehicleInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  vehicleText: {
    fontSize: 14,
    color: '#6b7280',
    marginLeft: 8,
  },
  changeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f3f4f6',
  },
  changeButtonText: {
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '600',
  },
  ordersHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  ordersTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  refreshText: {
    fontSize: 14,
    color: '#6b7280',
    marginLeft: 4,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  pedidoCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  pedidoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  comercioNombre: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  pedidoId: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  estadoBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  estadoText: {
    color: 'white',
    fontSize: 11,
    fontWeight: '600',
  },
  descripcion: {
    fontSize: 16,
    color: '#2c3e50',
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  infoText: {
    fontSize: 14,
    color: '#4b5563',
    flex: 1,
  },
  detallesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  detalleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  detalleText: {
    fontSize: 14,
    color: '#4b5563',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 18,
    color: '#9ca3af',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#d1d5db',
  },
  accionesContainer: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  accionesWrapper: {
    marginTop: 8,
    gap: 8,
  },
  incidenciaBtn: {
    backgroundColor: '#fef3c7',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#f59e0b',
  },
  incidenciaBtnText: {
    color: '#92400e',
    fontSize: 14,
    fontWeight: '600',
  },
  mapaBtnSecondary: {
    flex: 1,
    backgroundColor: '#6b7280',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  mapaBtnSecondaryText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  iniciarBtn: {
    flex: 1,
    backgroundColor: '#8b5cf6',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  iniciarBtnText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  completarBtn: {
    flex: 1,
    backgroundColor: '#10b981',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  completarBtnText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  modalHeader: {
    backgroundColor: 'white',
    paddingTop: 16,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f3f4f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  modalHeaderInfo: {
    flex: 1,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  statusBadgeContainer: {
    backgroundColor: 'white',
    marginHorizontal: 16,
    marginVertical: 16,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  statusBadge: {
    flex: 1,
  },
  statusBadgeTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  statusBadgeSubtitle: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  statusIndicator: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusIndicatorText: {
    color: 'white',
    fontSize: 11,
    fontWeight: '600',
  },
  mapContainer: {
    height: 300,
    marginHorizontal: 16,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  locationDetails: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  locationSection: {
    marginBottom: 16,
  },
  locationSectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 12,
  },
  locationCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  locationIconContainer: {
    marginRight: 12,
  },
  locationIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  locationInfo: {
    flex: 1,
  },
  locationName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 4,
  },
  locationAddress: {
    fontSize: 14,
    color: '#6b7280',
    lineHeight: 20,
  },
  locationNotesContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  locationNotes: {
    fontSize: 12,
    color: '#9ca3af',
    fontStyle: 'italic',
    flex: 1,
  },
  orderSummary: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  orderSummaryTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 12,
  },
  orderSummaryContent: {
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    paddingTop: 12,
  },
  orderDescription: {
    fontSize: 14,
    color: '#4b5563',
    marginBottom: 12,
  },
  orderAmount: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderAmountLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6b7280',
  },
  orderAmountValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  modalActions: {
    padding: 16,
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  actionButtonPrimary: {
    backgroundColor: '#8b5cf6',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  actionButtonSuccess: {
    backgroundColor: '#10b981',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  actionButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
});

