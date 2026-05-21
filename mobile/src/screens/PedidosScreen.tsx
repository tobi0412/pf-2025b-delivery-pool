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
  TextInput,
  Switch,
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
import { shiftApi, ShiftReservation } from '../services/shift.service';
import { getCachedQuery } from '../services/query-cache';
import { summarizeShiftBookings } from '../utils/shift-summary';
import { joinPoolRoute, parseJoinPoolUrl } from '../utils/join-pool-url';

export default function PedidosScreen() {
  const router = useRouter();
  const { repartidor, recargarRepartidor } = useAuth();
  const { pendingIntent, consumeIntent } = usePushNavigation();
  const enPool = repartidor?.pool_id != null;
  const recargarRepartidorRef = useRef(recargarRepartidor);
  const lastLocationSyncRef = useRef(0);
  const repartidorIdRef = useRef<number | null>(null);
  const [pedidos, setPedidos] = useState<PedidoResponse[]>([]);
  const [pendientes, setPendientes] = useState<PedidoResponse[]>([]);
  const [incidentModalVisible, setIncidentModalVisible] = useState(false);
  const [incidentPedidoId, setIncidentPedidoId] = useState<number | null>(null);
  const [incidentCode, setIncidentCode] = useState('CLIENT_ABSENT');
  const [incidentNotes, setIncidentNotes] = useState('');
  const [incidentSubmitting, setIncidentSubmitting] = useState(false);
  const [historial, setHistorial] = useState<PedidoResponse[]>([]);
  const [mostrarHistorial, setMostrarHistorial] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const realtimeStatus = useDeliveryRealtimeStatus();
  const connected = realtimeStatus === 'connected';
  const [mostrarMapa, setMostrarMapa] = useState(false);
  const [pedidoSeleccionado, setPedidoSeleccionado] = useState<PedidoResponse | null>(null);
  const [mostrarModalEfectivo, setMostrarModalEfectivo] = useState(false);
  const [comerciosLiquidacion, setComerciosLiquidacion] = useState<BusinessInfo[]>([]);
  const [repartidorLocation, setRepartidorLocation] = useState<Coordinates | null>(null);
  const [turnosHint, setTurnosHint] = useState('');
  const [availableOptimistic, setAvailableOptimistic] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const locationSubscriptionRef = useRef<any>(null);

  const blockedSettlement = repartidor?.cash_settlement_blocked === true;

  const cerrarMenu = () => setMenuVisible(false);

  const navegarDesdeMenu = (ruta: string) => {
    cerrarMenu();
    router.push(ruta);
  };

  const handleUnirsePool = () => {
    const parsed = parseJoinPoolUrl(inviteInput);
    if (!parsed) {
      Alert.alert(
        'Link inválido',
        'Pegá el link completo de invitación (debe incluir poolId y token).'
      );
      return;
    }
    setInviteInput('');
    router.push(joinPoolRoute(parsed));
  };

  // Mantener la referencia actualizada de recargarRepartidor
  useEffect(() => {
    recargarRepartidorRef.current = recargarRepartidor;
  }, [recargarRepartidor]);

  useEffect(() => {
    repartidorIdRef.current = repartidor?.id ?? null;
  }, [repartidor?.id]);

  useEffect(() => {
    setAvailableOptimistic(repartidor?.available ?? false);
  }, [repartidor?.available]);

  const cargarResumenTurnos = useCallback(async (opts?: { force?: boolean }) => {
    if (!enPool) {
      setTurnosHint('');
      return;
    }
    const cached = getCachedQuery<ShiftReservation[]>('shift-reservations');
    if (cached && !opts?.force) {
      setTurnosHint(summarizeShiftBookings(cached));
    }
    try {
      const bookings = await shiftApi.myReservations({ force: opts?.force });
      setTurnosHint(summarizeShiftBookings(bookings));
    } catch {
      if (!cached) setTurnosHint('');
    }
  }, [enPool]);

  useEffect(() => {
    void cargarResumenTurnos();
  }, [cargarResumenTurnos]);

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
        if (enPool) {
          try {
            const pending = await pedidosApi.obtenerPendientesPool(riderId);
            setPendientes(pending);
          } catch {
            setPendientes([]);
          }
        } else {
          setPendientes([]);
        }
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
    [riderId, enPool]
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
    onShiftBookingsChange: () => {
      shiftApi.invalidateBookingsCache();
      void cargarResumenTurnos({ force: true });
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
      void loadComerciosLiquidacion().catch((err) =>
        console.warn('No se pudieron precargar comercios para liquidación:', err)
      );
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

  const abrirIncidencia = (pedidoId: number) => {
    setIncidentPedidoId(pedidoId);
    setIncidentCode('CLIENT_ABSENT');
    setIncidentNotes('');
    setIncidentModalVisible(true);
  };

  const enviarIncidencia = async () => {
    if (incidentPedidoId == null) return;
    setIncidentSubmitting(true);
    try {
      await pedidosApi.reportarIncidencia(incidentPedidoId, incidentCode, incidentNotes.trim());
      setIncidentModalVisible(false);
      await cargarPedidos({ silent: true });
      if (pedidoSeleccionado?.id === incidentPedidoId) {
        setMostrarMapa(false);
        setPedidoSeleccionado(null);
      }
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo reportar la incidencia');
    } finally {
      setIncidentSubmitting(false);
    }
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

  const onToggleAvailable = (value: boolean) => {
    if (!repartidor || !enPool || blockedSettlement) return;
    const previous = availableOptimistic;
    setAvailableOptimistic(value);
    void repartidorApi
      .patchAvailability(repartidor.id, value)
      .then(() => recargarRepartidor())
      .catch((e) => {
        setAvailableOptimistic(previous);
        Alert.alert(
          'Error',
          e instanceof Error ? e.message : 'No se pudo actualizar disponibilidad'
        );
      });
  };

  const handleLiquidarEfectivo = () => {
    void loadComerciosLiquidacion()
      .catch((err) => console.warn('No se pudieron cargar comercios para liquidación:', err))
      .finally(() => setMostrarModalEfectivo(true));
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
          onPress={() => abrirIncidencia(item.id)}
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
          <TouchableOpacity
            style={styles.menuBtn}
            onPress={() => setMenuVisible(true)}
            accessibilityLabel="Menú"
          >
            <Ionicons name="menu" size={26} color="#374151" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.welcomeText}>Bienvenido,</Text>
            <Text style={styles.courierName}>
              {repartidor?.first_name} {repartidor?.surname}
            </Text>
          </View>
          <View style={styles.connectionIndicator}>
            <Ionicons
              name={connected ? 'wifi' : 'wifi-outline'}
              size={24}
              color={connected ? '#10b981' : '#ef4444'}
            />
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
          <View style={styles.poolJoinCard}>
            <Text style={styles.poolJoinTitle}>Unirse a un pool</Text>
            <Text style={styles.poolJoinHint}>
              Pegá el código de invitación o el link que te envió el administrador del pool.
            </Text>
            <TextInput
              style={styles.poolJoinInput}
              value={inviteInput}
              onChangeText={setInviteInput}
              placeholder="Código o link de invitación"
              placeholderTextColor="#9ca3af"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity style={styles.poolJoinBtn} onPress={handleUnirsePool}>
              <Text style={styles.poolJoinBtnText}>Continuar</Text>
            </TouchableOpacity>
          </View>
        )}

        {enPool && repartidor?.cash_settlement_blocked && (
          <TouchableOpacity
            style={styles.blockedBanner}
            onPress={() => router.push('/mi-pool')}
          >
            <Ionicons name="warning-outline" size={18} color="#b91c1c" />
            <Text style={styles.blockedBannerText}>
              Liquidación de efectivo bloqueada. No recibirás pedidos hasta regularizar. Tocá para ver detalles.
            </Text>
          </TouchableOpacity>
        )}

        {enPool && (
          <>
            <View style={styles.availabilityCard}>
              <View style={styles.availabilityTextCol}>
                <Text style={styles.availabilityLabel}>Disponible para pedidos</Text>
                <Text style={styles.availabilityHint}>
                  {availableOptimistic
                    ? 'Recibirás asignaciones automáticas en turno'
                    : 'Pausado: no recibirás pedidos nuevos'}
                </Text>
              </View>
              <Switch
                value={availableOptimistic}
                onValueChange={onToggleAvailable}
                disabled={blockedSettlement}
                trackColor={{ false: '#d1d5db', true: '#a5b4fc' }}
                thumbColor={availableOptimistic ? '#667eea' : '#f4f4f5'}
              />
            </View>

          </>
        )}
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
        ListHeaderComponent={
          <>
            {enPool && pendientes.length > 0 ? (
              <View style={styles.pendingSection}>
                <Text style={styles.pendingTitle}>En preparación en el pool</Text>
                <Text style={styles.pendingHint}>
                  Solo lectura. El sistema asigna automáticamente cuando estés en turno y disponible.
                </Text>
                {pendientes.map((p) => (
                  <View key={p.id} style={styles.pendingCard}>
                    <Text style={styles.pendingCardTitle}>Pedido #{p.id}</Text>
                    <Text style={styles.pendingCardSub} numberOfLines={1}>
                      {p.destination_address || 'Sin dirección'}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            {riderId != null && (
              <View style={styles.historialSection}>
                <TouchableOpacity
                  onPress={() => {
                    if (!mostrarHistorial && historial.length === 0) {
                      void pedidosApi.obtenerHistorialEntregados(riderId).then(setHistorial);
                    }
                    setMostrarHistorial((v) => !v);
                  }}
                >
                  <Text style={styles.historialToggle}>
                    {mostrarHistorial ? '▼' : '▶'} Entregas recientes ({historial.length || '…'})
                  </Text>
                </TouchableOpacity>
                {mostrarHistorial &&
                  historial.map((p) => (
                    <Text key={p.id} style={styles.historialItem}>
                      #{p.id} · ${pedidoAmount(p).toFixed(2)}
                    </Text>
                  ))}
              </View>
            )}
          </>
        }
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
      <Modal
        visible={incidentModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setIncidentModalVisible(false)}
      >
        <View style={styles.incidentOverlay}>
          <View style={styles.incidentCard}>
            <Text style={styles.incidentTitle}>Reportar incidencia</Text>
            <Text style={styles.incidentHint}>
              El pedido se cancelará sin penalización de honorario.
            </Text>
            {[
              { code: 'CLIENT_ABSENT', label: 'Cliente ausente' },
              { code: 'WRONG_ADDRESS', label: 'Dirección incorrecta' },
              { code: 'MERCHANT_CLOSED', label: 'Comercio cerrado' },
              { code: 'ORDER_DAMAGED', label: 'Pedido dañado' },
              { code: 'RIDER_EMERGENCY', label: 'Emergencia del rider' },
            ].map((o) => (
              <TouchableOpacity
                key={o.code}
                style={[
                  styles.incidentOption,
                  incidentCode === o.code && styles.incidentOptionActive,
                ]}
                onPress={() => setIncidentCode(o.code)}
              >
                <Text style={styles.incidentOptionText}>{o.label}</Text>
              </TouchableOpacity>
            ))}
            <Text style={styles.incidentLabel}>Notas (opcional)</Text>
            <TextInput
              style={styles.incidentInput}
              value={incidentNotes}
              onChangeText={setIncidentNotes}
              multiline
              placeholder="Detalle adicional…"
            />
            <TouchableOpacity
              style={styles.incidentSubmit}
              disabled={incidentSubmitting}
              onPress={() => void enviarIncidencia()}
            >
              <Text style={styles.incidentSubmitText}>
                {incidentSubmitting ? 'Enviando…' : 'Confirmar incidencia'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setIncidentModalVisible(false)}>
              <Text style={styles.incidentCancel}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ModalLiquidarEfectivo
        visible={mostrarModalEfectivo}
        repartidor={repartidor}
        businesses={comerciosLiquidacion}
        onClose={() => setMostrarModalEfectivo(false)}
        onLiquidado={recargarRepartidor}
      />

      <Modal
        visible={menuVisible}
        transparent
        animationType="fade"
        onRequestClose={cerrarMenu}
      >
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={cerrarMenu}>
          <View style={styles.menuPanel} onStartShouldSetResponder={() => true}>
            <Text style={styles.menuTitle}>Menú</Text>
            <TouchableOpacity style={styles.menuItem} onPress={() => navegarDesdeMenu('/mi-pool')}>
              <MaterialCommunityIcons name="office-building" size={20} color="#667eea" />
              <Text style={styles.menuItemText}>Mi pool</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.menuItem} onPress={() => navegarDesdeMenu('/mi-perfil')}>
              <MaterialCommunityIcons name="account-circle" size={20} color="#667eea" />
              <Text style={styles.menuItemText}>Mi perfil</Text>
            </TouchableOpacity>
            {enPool ? (
              <TouchableOpacity style={styles.menuItem} onPress={() => navegarDesdeMenu('/mis-turnos')}>
                <MaterialCommunityIcons name="calendar-clock" size={20} color="#667eea" />
                <View style={styles.menuItemTextCol}>
                  <Text style={styles.menuItemText}>Gestionar turnos</Text>
                  {turnosHint ? <Text style={styles.menuItemHint}>{turnosHint}</Text> : null}
                </View>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.menuCloseBtn} onPress={cerrarMenu}>
              <Text style={styles.menuCloseText}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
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
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  headerCenter: {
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
  menuBtn: {
    padding: 4,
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
  availabilityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    padding: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  availabilityTextCol: { flex: 1, marginRight: 12 },
  availabilityLabel: { fontSize: 15, fontWeight: '600', color: '#374151' },
  availabilityHint: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
  },
  menuPanel: {
    marginTop: 56,
    marginLeft: 12,
    minWidth: 240,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  menuTitle: { fontSize: 16, fontWeight: '700', color: '#374151', marginBottom: 8 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  menuItemTextCol: { flex: 1, gap: 2 },
  menuItemText: { color: '#374151', fontSize: 15, fontWeight: '600' },
  menuItemHint: { color: '#6b7280', fontSize: 11 },
  menuCloseBtn: { paddingVertical: 10, alignItems: 'center', marginTop: 4 },
  menuCloseText: { color: '#667eea', fontWeight: '600', fontSize: 14 },
  poolJoinCard: {
    marginTop: 10,
    padding: 12,
    backgroundColor: '#fffbeb',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  poolJoinTitle: { fontSize: 15, fontWeight: '700', color: '#92400e' },
  poolJoinHint: { fontSize: 13, color: '#b45309', marginTop: 4, lineHeight: 18 },
  poolJoinInput: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    backgroundColor: '#fff',
    color: '#1f2937',
  },
  poolJoinBtn: {
    marginTop: 8,
    backgroundColor: '#667eea',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  poolJoinBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  blockedBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 10,
    padding: 12,
    backgroundColor: '#fef2f2',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  blockedBannerText: {
    flex: 1,
    fontSize: 13,
    color: '#991b1b',
    lineHeight: 18,
  },
  pendingSection: {
    marginBottom: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  pendingTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  pendingHint: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 4,
    marginBottom: 8,
  },
  pendingCard: {
    backgroundColor: '#fffbeb',
    borderRadius: 8,
    padding: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  pendingCardTitle: {
    fontWeight: '600',
    fontSize: 14,
  },
  pendingCardSub: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  incidentOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  incidentCard: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
    maxHeight: '85%',
  },
  incidentTitle: { fontSize: 18, fontWeight: '700' },
  incidentHint: { fontSize: 13, color: '#666', marginVertical: 8 },
  incidentOption: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 6,
  },
  incidentOptionActive: { borderColor: '#667eea', backgroundColor: '#eef2ff' },
  incidentOptionText: { fontSize: 14 },
  incidentLabel: { fontSize: 14, fontWeight: '600', marginTop: 8 },
  incidentInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 10,
    minHeight: 72,
    marginTop: 4,
    textAlignVertical: 'top',
  },
  incidentSubmit: {
    backgroundColor: '#dc2626',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  incidentSubmitText: { color: '#fff', fontWeight: '600' },
  incidentCancel: { textAlign: 'center', color: '#667eea', marginTop: 12 },
  historialSection: { marginBottom: 12 },
  historialToggle: { fontSize: 14, fontWeight: '600', color: '#667eea' },
  historialItem: { fontSize: 13, color: '#555', marginTop: 4 },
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
