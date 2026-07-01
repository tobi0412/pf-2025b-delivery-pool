import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { PedidoResponse, OrderStatus, pedidoAmount, isRiderActiveStatus } from '../types/pedido';
import { pedidosApi } from '../services/api.service';
import { repartidorApi } from '../services/repartidor.service';
import { useAuth } from '../contexts/AuthContext';
import {
  useDeliverySync,
  useDeliveryRealtimeStatus,
  useDeliveryOrdersPollingMode,
} from '../contexts/DeliverySyncContext';
import { usePushNavigation } from '../contexts/PushNavigationContext';
import { riderCashAmount, riderCashLimit } from '../types/repartidor';
import { paymentApi, type CashSettlementRecord } from '../services/payment.service';
import RiderMapView, { type RiderNavInstruction } from '../components/RiderMapView';
import RiderOrdersSheet from '../components/RiderOrdersSheet';
import RiderInicioPanel from '../components/RiderInicioPanel';
import RiderIdleHome from '../components/RiderIdleHome';
import RiderShiftTurnoCard from '../components/RiderShiftTurnoCard';
import RiderActivityPanel from '../components/RiderActivityPanel';
import RiderDraggableSheet from '../components/RiderDraggableSheet';
import ModalLiquidarEfectivo from '../components/ModalLiquidarEfectivo';
import RiderDrawerMenu, { type RiderDrawerItem } from '../components/RiderDrawerMenu';
import OfflineSyncBanner from '../components/OfflineSyncBanner';
import OfflineConflictModal from '../components/OfflineConflictModal';
import {
  orderCommandService,
  offlineSyncEngine,
  fetchConnectivity,
  QueueFullError,
  type OrderSnapshot,
} from '../offline';
import { isAxiosNetworkError } from '../utils/dev-api-hint';
import {
  isActivePedido,
  riderRoutePlanSignature,
  type RiderRoutePlan,
} from '../utils/rider-route-plan';
import { locationService } from '../services/location.service';
import { Coordinates, type RiderPosition } from '../services/geocoding.service';
import { shiftApi, ShiftReservation } from '../services/shift.service';
import { getCachedQuery } from '../services/query-cache';
import { summarizeShiftBookings } from '../utils/shift-summary';
import { routeService } from '../services/route.service';
import { riderUi } from '../theme/rider-ui';
import { joinPoolRoute, parseJoinPoolUrl } from '../utils/join-pool-url';
import { extractApiErrorMessage } from '../utils/api-error';
import { isNearCoordinates } from '../utils/geofence';
import { coordinatesFromStored } from '../utils/coordinates';
import { STOP_ACTION_RADIUS_M } from '../utils/rider-route-plan';
import IncidentReportModal from '../components/IncidentReportModal';
import { incidentCodesForOrder, returningPanelMessage, riderAwaitingMerchantPanelTitle } from '../constants/incident-codes';
import { isRiderRouteOperationalStatus, isRiderWaitingOnMerchantStatus } from '../types/pedido';
import PoolJoinEntryCard from '../components/PoolJoinEntryCard';
import JoinRequestBanner from '../components/JoinRequestBanner';
import type { PoolJoinRequest } from '../types/pool-discovery';
import RiderPedidoCard from '../components/RiderPedidoCard';
import RiderMapPendingSection from '../components/RiderMapPendingSection';
import RiderQuickLinkGrid from '../components/RiderQuickLinkGrid';

export default function PedidosScreen() {
  const router = useRouter();
  const { repartidor, recargarRepartidor } = useAuth();
  const { pendingIntent, consumeIntent } = usePushNavigation();
  const enPool = repartidor?.pool_id != null;
  const recargarRepartidorRef = useRef(recargarRepartidor);
  const lastLocationSyncRef = useRef(0);
  const repartidorIdRef = useRef<number | null>(null);
  const [pedidos, setPedidos] = useState<OrderSnapshot[]>([]);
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
  const [vistaOperativa, setVistaOperativa] = useState<'ruta' | 'inicio'>('ruta');
  const [routePlan, setRoutePlan] = useState<RiderRoutePlan | null>(null);
  const [navigationActive, setNavigationActive] = useState(false);
  const [navInstruction, setNavInstruction] = useState<RiderNavInstruction | null>(null);
  const [mapStageHeight, setMapStageHeight] = useState(0);
  const [mostrarModalEfectivo, setMostrarModalEfectivo] = useState(false);
  const [cashSettlements, setCashSettlements] = useState<CashSettlementRecord[]>([]);
  const [repartidorLocation, setRepartidorLocation] = useState<RiderPosition | null>(null);
  const [turnosHint, setTurnosHint] = useState('');
  const [menuVisible, setMenuVisible] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [activeJoinRequest, setActiveJoinRequest] = useState<PoolJoinRequest | null>(null);
  const locationSubscriptionRef = useRef<any>(null);

  const blockedSettlement = repartidor?.cash_settlement_blocked === true;
  const settlementRequired =
    repartidor?.settlement_required === true ||
    (riderCashAmount(repartidor) >= riderCashLimit(repartidor) &&
      riderCashLimit(repartidor) > 0 &&
      riderCashAmount(repartidor) > 0);
  const settlementDueBusinessId = repartidor?.settlement_due_business_id ?? null;
  const settlementDueDeadline = repartidor?.settlement_due_deadline_at ?? null;
  const inSettlementGrace =
    settlementRequired && settlementDueBusinessId != null && settlementDueDeadline != null;

  const formatGraceCountdown = (iso: string) => {
    const ms = new Date(iso).getTime() - Date.now();
    if (ms <= 0) return 'gracia vencida';
    const totalMin = Math.ceil(ms / 60000);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return h > 0 ? `${h}h ${m}m` : `${m} min`;
  };
  const pendingSettlement = useMemo(
    () => cashSettlements.find((s) => s.status === 'PENDING') ?? null,
    [cashSettlements],
  );

  const cargarRendiciones = useCallback(async () => {
    if (!repartidor?.id) {
      setCashSettlements([]);
      return;
    }
    try {
      const list = await paymentApi.listMyCashSettlements();
      setCashSettlements(list);
    } catch {
      setCashSettlements([]);
    }
  }, [repartidor?.id]);

  const cerrarMenu = () => setMenuVisible(false);

  const menuItems = useMemo((): RiderDrawerItem[] => {
    const items: RiderDrawerItem[] = [
      {
        key: 'pool',
        label: 'Mi pool',
        icon: 'office-building',
        onPress: () => router.push('/mi-pool'),
      },
      {
        key: 'perfil',
        label: 'Mi perfil',
        icon: 'account-circle',
        onPress: () => router.push('/mi-perfil'),
      },
    ];
    if (enPool) {
      items.push({
        key: 'turnos',
        label: 'Gestionar turnos',
        hint: turnosHint || undefined,
        icon: 'calendar-clock',
        onPress: () => router.push('/mis-turnos'),
      });
      items.push({
        key: 'liquidaciones',
        label: 'Liquidaciones',
        icon: 'script-text-outline',
        onPress: () => router.push('/liquidaciones'),
      });
    }
    return items;
  }, [enPool, router, turnosHint]);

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

  useEffect(() => {
    void cargarRendiciones();
  }, [cargarRendiciones]);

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
        const subscription = await locationService.watchPosition(
          (coords) => {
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
          },
          { highFrequency: navigationActive },
        );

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
  }, [repartidor?.id, navigationActive]);

  const riderId = repartidor?.id;

  const cargarPedidos = useCallback(
    async (opts?: { silent?: boolean; refresh?: boolean }): Promise<OrderSnapshot[]> => {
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

        const connectivity = await fetchConnectivity();
        if (connectivity === 'offline') {
          const cached = await offlineSyncEngine.loadOrdersCache();
          const merged = offlineSyncEngine.mergeWithServer(cached);
          setPedidos(merged);
          return merged;
        }

        const activos = await pedidosApi.obtenerActivosPorRepartidor(riderId);
        const merged = offlineSyncEngine.mergeWithServer(activos);
        await offlineSyncEngine.persistOrdersCache(activos);
        setPedidos(merged);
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
        return merged;
      } catch (error) {
        if (!isAxiosNetworkError(error)) {
          console.error('Error al cargar pedidos:', error);
        }
        const cached = await offlineSyncEngine.loadOrdersCache();
        if (cached.length > 0) {
          const merged = offlineSyncEngine.mergeWithServer(cached);
          setPedidos(merged);
          return merged;
        }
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

  const refrescarEfectivoYPerfil = useCallback(() => {
    void recargarRepartidorRef.current().catch((err) =>
      console.error('Error recargando repartidor:', err)
    );
    void cargarRendiciones();
  }, [cargarRendiciones]);

  useDeliverySync({
    onOrdersChange: () => {
      void cargarPedidos({ silent: true });
    },
    onRiderProfileChange: refrescarEfectivoYPerfil,
    onCashSettlementsChange: () => {
      void cargarRendiciones();
      void recargarRepartidorRef.current().catch((err) =>
        console.error('Error recargando repartidor tras rendición:', err)
      );
    },
    onShiftBookingsChange: () => {
      shiftApi.invalidateReservationsCache();
      void cargarResumenTurnos({ force: true });
    },
  });

  useFocusEffect(
    useCallback(() => {
      if (!enPool) return;
      void cargarResumenTurnos({ force: true });
      if (riderId != null) {
        void cargarPedidos({ silent: true });
        refrescarEfectivoYPerfil();
      }
    }, [enPool, riderId, cargarResumenTurnos, cargarPedidos, refrescarEfectivoYPerfil])
  );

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
          await cargarPedidos({ silent: true });
          setVistaOperativa('ruta');
        } catch (e) {
          console.error('No se pudo abrir pedido desde push:', e);
        }
      })();
      return;
    }

    if (intent.type === 'ORDER_DESTINATION_UPDATED') {
      void (async () => {
        try {
          await cargarPedidos({ silent: true });
          setVistaOperativa('ruta');
          setNavigationActive(false);
          Alert.alert(
            'Dirección actualizada',
            `El comercio corrigió la dirección del pedido #${intent.orderId}. Ya podés continuar la entrega.`
          );
        } catch (e) {
          console.error('No se pudo refrescar pedido tras corrección de dirección:', e);
        }
      })();
    }
  }, [pendingIntent, repartidor, consumeIntent, router, cargarPedidos]);

  const iniciarEntrega = async (pedidoId: number) => {
    if (!repartidor) return;
    const current = pedidos.find((p) => p.id === pedidoId);
    if (!current) return;

    guardCashAction(current, async () => {
      try {
        const result = await orderCommandService.transitionStatus(
          current,
          OrderStatus.IN_TRAVEL
        );
        setPedidos((prev) =>
          prev.map((p) => (p.id === pedidoId ? result.order : p))
        );
      } catch (error) {
        if (error instanceof QueueFullError) {
          Alert.alert('Cola llena', error.message);
        } else {
          console.error('Error al iniciar entrega:', error);
          Alert.alert('Error', 'No se pudo iniciar la entrega');
        }
      }
    });
  };

  const iniciarEntregasEnComercio = async (businessId: number, orderIds: number[]) => {
    for (const id of orderIds) {
      const p = pedidos.find((o) => o.id === id);
      if (p?.status === OrderStatus.ASSIGNED && p.business.id === businessId) {
        await iniciarEntrega(id);
      }
    }
  };

  const abrirIncidencia = (pedidoId: number) => {
    const current = pedidos.find((p) => p.id === pedidoId);
    const status = current?.status ?? OrderStatus.IN_TRAVEL;
    const allowed = incidentCodesForOrder(status);
    setIncidentPedidoId(pedidoId);
    setIncidentCode(allowed[0]?.code ?? 'RIDER_EMERGENCY');
    setIncidentNotes('');
    setIncidentModalVisible(true);
  };

  const marcarDevolucionEnComercio = async (pedidoId: number) => {
    try {
      const updated = await pedidosApi.marcarDevolucionEnComercio(pedidoId);
      setPedidos((prev) => prev.map((p) => (p.id === pedidoId ? { ...p, ...updated } : p)));
    } catch (e) {
      Alert.alert('Error', extractApiErrorMessage(e, 'No se pudo registrar la llegada al comercio'));
    }
  };

  const enviarIncidencia = async () => {
    if (incidentPedidoId == null) return;
    const current = pedidos.find((p) => p.id === incidentPedidoId);
    if (!current) return;

    setIncidentSubmitting(true);
    try {
      let riderLocation: { latitude: number; longitude: number } | null = null;
      if (incidentCode === 'MERCHANT_CLOSED') {
        const businessCoords = coordinatesFromStored(
          current.business.latitude,
          current.business.longitude
        );
        riderLocation = await locationService.getCurrentLocation();
        if (
          !riderLocation ||
          !businessCoords ||
          !isNearCoordinates(riderLocation, businessCoords, STOP_ACTION_RADIUS_M)
        ) {
          Alert.alert(
            'Ubicación requerida',
            'Tenés que estar en el local del comercio para reportar que está cerrado.'
          );
          return;
        }
      }

      const result = await orderCommandService.reportIncident(
        current,
        incidentCode,
        incidentNotes.trim(),
        riderLocation
      );
      setPedidos((prev) => {
        const others = prev.filter((p) => p.id !== result.order.id);
        return isRiderActiveStatus(result.order.status) ? [...others, result.order] : others;
      });
      setIncidentModalVisible(false);
      void cargarPedidos({ silent: true });
    } catch (e) {
      if (e instanceof QueueFullError) {
        Alert.alert('Cola llena', e.message);
      } else {
        Alert.alert(
          'Error',
          extractApiErrorMessage(e, 'No se pudo reportar la incidencia')
        );
      }
    } finally {
      setIncidentSubmitting(false);
    }
  };

  const completarEntrega = async (pedidoId: number) => {
    if (!repartidor) return;
    const current = pedidos.find((p) => p.id === pedidoId);
    if (!current) return;

    guardCashAction(current, () => {
      Alert.alert(
        'Confirmar entrega',
        '¿Confirmas que el pedido fue entregado?',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Confirmar',
            onPress: async () => {
              try {
                const result = await orderCommandService.transitionStatus(
                  current,
                  OrderStatus.DELIVERED
                );

                if (result.queued) {
                  setPedidos((prev) =>
                    prev.map((p) => (p.id === pedidoId ? result.order : p))
                  );
                } else {
                  await recargarRepartidor();
                  setPedidos((prev) => prev.filter((p) => p.id !== pedidoId));
                }
              } catch (error) {
                if (error instanceof QueueFullError) {
                  Alert.alert('Cola llena', error.message);
                } else {
                  console.error('Error al completar entrega:', error);
                  Alert.alert('Error', 'No se pudo marcar como entregado');
                }
              }
            },
          },
        ]
      );
    });
  };

  const handleLiquidarEfectivo = () => {
    if (pendingSettlement) {
      Alert.alert(
        'Rendición pendiente',
        `Esperando confirmación de ${pendingSettlement.business_name ?? 'el comercio'} por $${Number(pendingSettlement.amount).toFixed(2)}.`
      );
      return;
    }
    setMostrarModalEfectivo(true);
  };

  const isCashOrder = (order: OrderSnapshot | PedidoResponse) =>
    (order.payment_method ?? '').trim().toUpperCase() === 'CASH';

  const guardCashAction = (order: OrderSnapshot | PedidoResponse, action: () => void | Promise<void>) => {
    if (!settlementRequired || !isCashOrder(order)) {
      void action();
      return;
    }
    const pickupBusinessId = order.business?.id;
    if (inSettlementGrace && pickupBusinessId === settlementDueBusinessId) {
      if (!pendingSettlement) {
        Alert.alert(
          'Rendí efectivo primero',
          `Antes de retirar en ${repartidor?.settlement_due_business_name ?? repartidor?.settlement_hint_business_name ?? 'el comercio sugerido'}, registrá la rendición de efectivo.`,
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Liquidar', onPress: () => void handleLiquidarEfectivo() },
          ]
        );
        return;
      }
      void action();
      return;
    }
    if (inSettlementGrace && pickupBusinessId !== settlementDueBusinessId) {
      Alert.alert(
        'Rendí en el comercio sugerido',
        repartidor?.settlement_due_business_name
          ? `Primero rendí en ${repartidor.settlement_due_business_name} antes de continuar con otros pedidos en efectivo.`
          : 'Primero rendí en el comercio sugerido antes de continuar con otros pedidos en efectivo.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Liquidar', onPress: () => void handleLiquidarEfectivo() },
        ]
      );
      return;
    }
    Alert.alert(
      'Rendí efectivo primero',
      repartidor?.settlement_hint_business_name
        ? `Alcanzaste el tope. Rendí en ${repartidor.settlement_hint_business_name} antes de continuar con pedidos en efectivo.`
        : 'Alcanzaste el tope de efectivo. Rendí antes de continuar con pedidos en efectivo.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Liquidar', onPress: () => void handleLiquidarEfectivo() },
      ]
    );
  };

  const pedidosActivos = useMemo(
    () => pedidos.filter(isActivePedido),
    [pedidos],
  );
  const tieneActivos = pedidosActivos.length > 0;
  const pedidosOperativos = useMemo(
    () => pedidosActivos.filter((p) => isRiderRouteOperationalStatus(p.status)),
    [pedidosActivos],
  );
  const pedidosEsperandoComercio = useMemo(
    () => pedidosActivos.filter((p) => isRiderWaitingOnMerchantStatus(p.status)),
    [pedidosActivos],
  );
  const soloEsperandoComercio =
    pedidosActivos.length > 0 &&
    pedidosOperativos.length === 0 &&
    pedidosEsperandoComercio.length > 0;

  useDeliveryOrdersPollingMode(
    pedidosEsperandoComercio.length > 0
      ? 'waiting'
      : tieneActivos
        ? 'normal'
        : 'idle'
  );

  const handleRoutePlanReady = useCallback((plan: RiderRoutePlan) => {
    setRoutePlan((prev) => {
      if (prev && riderRoutePlanSignature(prev) === riderRoutePlanSignature(plan)) {
        return prev;
      }
      return plan;
    });
  }, []);

  useEffect(() => {
    setNavigationActive(false);
  }, [routePlan?.siguienteParada?.key]);

  useEffect(() => {
    if (navigationActive) return;
    const stop = routePlan?.siguienteParada;
    if (!stop || !repartidorLocation) {
      setNavInstruction(null);
      return;
    }
    let cancelled = false;
    void routeService
      .calculateRoute(repartidorLocation, stop.coordinates)
      .then((route) => {
        if (cancelled) return;
        setNavInstruction({
          instruction: 'Vista general del recorrido',
          distanceLabel: routeService.formatDistance(route.distance),
          durationLabel: routeService.formatDuration(route.duration),
          stepDistanceLabel: routeService.formatDistance(route.distance),
          distanceToManeuverLabel: routeService.formatDistance(route.distance),
          maneuverLine: 'Iniciá navegación para ver giros paso a paso',
          thenLine: null,
        });
      })
      .catch(() => {
        if (!cancelled) setNavInstruction(null);
      });
    return () => {
      cancelled = true;
    };
  }, [
    navigationActive,
    routePlan?.siguienteParada?.key,
    repartidorLocation?.latitude,
    repartidorLocation?.longitude,
  ]);

  const handleNavInstruction = useCallback(
    (info: RiderNavInstruction | null) => {
      if (navigationActive) setNavInstruction(info);
    },
    [navigationActive],
  );

  const handleShiftChanged = useCallback(() => {
    void recargarRepartidor();
    void cargarResumenTurnos({ force: true });
    void cargarPedidos({ refresh: true });
  }, [recargarRepartidor, cargarResumenTurnos, cargarPedidos]);

  const getEstadoColor = (estado: string) => {
    const colores: Record<string, string> = {
      PENDING: '#eab308',
      READY: '#3b82f6',
      ASSIGNED: '#f59e0b',
      IN_TRAVEL: '#8b5cf6',
      RETURNING: '#ea580c',
      AWAITING_ADDRESS_FIX: '#d97706',
      AWAITING_MERCHANT_REMEDIATION: '#7c3aed',
      AWAITING_MERCHANT_CLOSED_CONFIRM: '#be123c',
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
      RETURNING: 'Devolución pendiente',
      AWAITING_ADDRESS_FIX: 'Esperando dirección',
      AWAITING_MERCHANT_REMEDIATION: 'Esperando comercio',
      AWAITING_MERCHANT_CLOSED_CONFIRM: 'Esperando confirmación',
      DELIVERED: 'Entregado',
      CANCELLED: 'Cancelado',
    };
    return textos[estado] || estado;
  };

  const getOrderStatusLabel = (item: OrderSnapshot) => {
    if (item._syncPendingDelivered) {
      return 'Entregado (pendiente de sync)';
    }
    return getEstadoTexto(item.status);
  };

  const renderPedido = ({ item }: { item: OrderSnapshot }) => (
    <RiderPedidoCard
      item={item}
      borderColor={getEstadoBorderColor(item.status)}
      estadoColor={getEstadoColor(item.status)}
      estadoLabel={getOrderStatusLabel(item)}
      onIniciar={iniciarEntrega}
      onCompletar={completarEntrega}
      onIncidencia={abrirIncidencia}
      onMarcarDevolucion={marcarDevolucionEnComercio}
      returningHint={
        item.status === OrderStatus.RETURNING
          ? returningPanelMessage(item.business.name)
          : null
      }
    />
  );

  const renderHeaderTop = (compact?: boolean) => (
    <View style={styles.headerTop}>
      <TouchableOpacity
        style={styles.menuBtn}
        onPress={() => setMenuVisible(true)}
        accessibilityLabel="Menú"
      >
        <Ionicons name="menu" size={26} color="#374151" />
      </TouchableOpacity>
      <View style={styles.headerCenter}>
        {!compact && <Text style={styles.welcomeText}>Bienvenido,</Text>}
        <Text style={compact ? styles.courierNameCompact : styles.courierName}>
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
  );

  const renderVistaToggle = () => (
    <View style={styles.vistaToggle}>
      <TouchableOpacity
        style={[styles.vistaToggleBtn, vistaOperativa === 'ruta' && styles.vistaToggleBtnActive]}
        onPress={() => setVistaOperativa('ruta')}
      >
        <Text
          style={[
            styles.vistaToggleText,
            vistaOperativa === 'ruta' && styles.vistaToggleTextActive,
          ]}
        >
          Ruta
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.vistaToggleBtn, vistaOperativa === 'inicio' && styles.vistaToggleBtnActive]}
        onPress={() => setVistaOperativa('inicio')}
      >
        <Text
          style={[
            styles.vistaToggleText,
            vistaOperativa === 'inicio' && styles.vistaToggleTextActive,
          ]}
        >
          Inicio
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderHomeBlocks = () => (
    <>
      <View style={styles.cashBalanceCard}>
          <View style={styles.cashIconContainer}>
            <MaterialCommunityIcons name="wallet" size={24} color={riderUi.accent} />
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

        {!enPool && !activeJoinRequest && (
            <PoolJoinEntryCard
              inviteInput={inviteInput}
              onInviteInputChange={setInviteInput}
              onExplore={() => router.push('/explorar-pools')}
              onJoinInvite={handleUnirsePool}
              blocked={repartidor?.pool_join_blocked === true}
            />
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

        {enPool && !repartidor?.cash_settlement_blocked ? (
          <RiderShiftTurnoCard
            poolId={repartidor?.pool_id}
            onShiftChanged={handleShiftChanged}
          />
        ) : null}
    </>
  );

  const idleActivityPanel =
    riderId != null || cashSettlements.length > 0 ? (
      <RiderActivityPanel
        settlements={cashSettlements}
        historial={historial}
        historialExpanded={mostrarHistorial}
        onToggleHistorial={() => {
          if (!mostrarHistorial && historial.length === 0 && riderId != null) {
            void pedidosApi.obtenerHistorialEntregados(riderId).then(setHistorial);
          }
          setMostrarHistorial((v) => !v);
        }}
        formatPedidoAmount={pedidoAmount}
      />
    ) : null;

  const toggleHistorial = () => {
    if (!mostrarHistorial && historial.length === 0 && riderId != null) {
      void pedidosApi.obtenerHistorialEntregados(riderId).then(setHistorial);
    }
    setMostrarHistorial((v) => !v);
  };

  const listHeaderExtras = (
    <>
      {enPool ? <RiderMapPendingSection pendientes={pendientes} /> : null}
      <RiderActivityPanel
        embedded
        settlements={cashSettlements}
        historial={historial}
        historialExpanded={mostrarHistorial}
        onToggleHistorial={toggleHistorial}
        formatPedidoAmount={pedidoAmount}
      />
    </>
  );

  const mapQuickLinks = enPool
    ? [
        { key: 'pool', label: 'Mi pool', icon: 'account-group-outline' as const, onPress: () => router.push('/mi-pool') },
        { key: 'turnos', label: 'Mis turnos', icon: 'calendar-clock-outline' as const, onPress: () => router.push('/mis-turnos') },
        { key: 'liquidaciones', label: 'Cobros', icon: 'script-text-outline' as const, onPress: () => router.push('/liquidaciones') },
        { key: 'perfil', label: 'Mi perfil', icon: 'account-outline' as const, onPress: () => router.push('/mi-perfil') },
      ]
    : [];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <OfflineSyncBanner />
      {pendingSettlement ? (
        <View style={styles.pendingSettlementBanner}>
          <MaterialCommunityIcons name="clock-outline" size={18} color="#92400e" />
          <Text style={styles.pendingSettlementText}>
            Esperando confirmación de {pendingSettlement.business_name ?? 'comercio'} (${Number(pendingSettlement.amount).toFixed(0)})
          </Text>
        </View>
      ) : null}
      {enPool && settlementRequired && !pendingSettlement && !blockedSettlement ? (
        <TouchableOpacity style={styles.settlementRequiredBanner} onPress={handleLiquidarEfectivo}>
          <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#b45309" />
          <Text style={styles.settlementRequiredText}>
            {inSettlementGrace && settlementDueDeadline
              ? `Rendí en ${repartidor?.settlement_due_business_name ?? repartidor?.settlement_hint_business_name ?? 'el comercio sugerido'} al próximo retiro · quedan ${formatGraceCountdown(settlementDueDeadline)}`
              : repartidor?.settlement_hint_business_name
                ? `Alcanzaste el tope. Rendí en ${repartidor.settlement_hint_business_name} antes de seguir con pedidos en efectivo.`
                : 'Alcanzaste el tope de efectivo. Rendí antes de seguir con pedidos en efectivo.'}
          </Text>
        </TouchableOpacity>
      ) : null}
      {soloEsperandoComercio ? (
        <View style={styles.awaitingMerchantBanner}>
          <MaterialCommunityIcons name="clock-outline" size={18} color="#92400e" />
          <Text style={styles.awaitingMerchantBannerText}>
            {riderAwaitingMerchantPanelTitle(pedidosEsperandoComercio[0].status)}
            {pedidosEsperandoComercio.length === 1
              ? ` · pedido #${pedidosEsperandoComercio[0].id}`
              : ` · ${pedidosEsperandoComercio.length} pedidos`}
          </Text>
        </View>
      ) : null}
      {!enPool ? (
        <JoinRequestBanner
          compact
          onRequestChange={setActiveJoinRequest}
          onComplete={(poolId, requestId) =>
            router.push(`/completar-ingreso-pool?poolId=${poolId}&requestId=${requestId}`)
          }
          onViewRequests={() => router.push('/explorar-pools')}
        />
      ) : null}
      <OfflineConflictModal onRefreshOrders={() => void cargarPedidos({ silent: true })} />
      {tieneActivos ? (
        <View style={styles.mapModeRoot}>
          <View style={styles.headerCompact}>
            {renderHeaderTop(true)}
            <View style={styles.headerCompactRow}>
              <TouchableOpacity style={styles.cashChip} onPress={handleLiquidarEfectivo}>
                <MaterialCommunityIcons name="wallet" size={16} color="#3b82f6" />
                <Text style={styles.cashChipText}>
                  ${riderCashAmount(repartidor).toFixed(0)}
                </Text>
              </TouchableOpacity>
              {renderVistaToggle()}
            </View>
          </View>

          <View
            style={styles.mapStage}
            onLayout={(e) => {
              const h = e.nativeEvent.layout.height;
              if (h > 0) setMapStageHeight(h);
            }}
          >
            <RiderMapView
              pedidosActivos={pedidosActivos}
              repartidorLocation={repartidorLocation}
              onPlanReady={handleRoutePlanReady}
              navMode={navigationActive ? 'navigating' : 'overview'}
              onNavInstruction={handleNavInstruction}
            />

            <RiderDraggableSheet
              key={vistaOperativa}
              stageHeight={mapStageHeight}
              initialSnap="collapsed"
              snapFractions={
                vistaOperativa === 'ruta' ? [0.28, 0.55, 0.9] : [0.22, 0.58, 0.92]
              }
            >
              {({ cycleSnap, snap }) =>
                vistaOperativa === 'ruta' ? (
                  <RiderOrdersSheet
                    plan={routePlan}
                    pedidosActivos={pedidosActivos}
                    pendientes={pendientes}
                    repartidorLocation={repartidorLocation}
                    navigationActive={navigationActive}
                    navInstruction={navInstruction}
                    onStartNavigation={() => setNavigationActive(true)}
                    onEndNavigation={() => setNavigationActive(false)}
                    onRetirarEnComercio={(businessId, orderIds) =>
                      void iniciarEntregasEnComercio(businessId, orderIds)
                    }
                    onEntregar={(id) => completarEntrega(id)}
                    onIncidencia={abrirIncidencia}
                    getEstadoColor={getEstadoColor}
                    getEstadoTexto={getEstadoTexto}
                    cycleSnap={cycleSnap}
                    snap={snap}
                  />
                ) : (
                  <RiderInicioPanel
                    snap={snap}
                    cycleSnap={cycleSnap}
                    homeBlocks={renderHomeBlocks()}
                    quickLinks={<RiderQuickLinkGrid items={mapQuickLinks} />}
                    pedidosActivos={pedidosActivos}
                    renderPedido={(item) => renderPedido({ item })}
                    listExtras={listHeaderExtras}
                    onRefresh={() => {
            void cargarPedidos({ refresh: true });
            refrescarEfectivoYPerfil();
          }}
                  />
                )
              }
            </RiderDraggableSheet>
          </View>
        </View>
      ) : (
        <RiderIdleHome
          repartidor={repartidor}
          enPool={enPool}
          connected={connected}
          turnosHint={turnosHint}
          pendientes={pendientes}
          activeJoinRequest={activeJoinRequest}
          homeBlocks={renderHomeBlocks()}
          activityPanel={idleActivityPanel}
          header={<View style={styles.idleHeaderWrap}>{renderHeaderTop()}</View>}
          refreshing={refreshing}
          onRefresh={() => {
            void cargarPedidos({ refresh: true });
            refrescarEfectivoYPerfil();
          }}
        />
      )}

      <IncidentReportModal
        visible={incidentModalVisible}
        code={incidentCode}
        notes={incidentNotes}
        orderStatus={
          pedidos.find((p) => p.id === incidentPedidoId)?.status ?? OrderStatus.IN_TRAVEL
        }
        clientPhone={pedidos.find((p) => p.id === incidentPedidoId)?.client_phone}
        submitting={incidentSubmitting}
        onChangeCode={setIncidentCode}
        onChangeNotes={setIncidentNotes}
        onConfirm={() => void enviarIncidencia()}
        onClose={() => setIncidentModalVisible(false)}
      />

      <ModalLiquidarEfectivo
        visible={mostrarModalEfectivo}
        repartidor={repartidor}
        hasPendingSettlement={pendingSettlement != null}
        onClose={() => setMostrarModalEfectivo(false)}
        onLiquidado={async () => {
          await recargarRepartidor();
          await cargarRendiciones();
        }}
        onSettlementRequested={() => void cargarRendiciones()}
      />

      <RiderDrawerMenu
        visible={menuVisible}
        onClose={cerrarMenu}
        userName={`${repartidor?.first_name ?? ''} ${repartidor?.surname ?? ''}`.trim()}
        items={menuItems}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: riderUi.bg,
  },
  mapModeRoot: {
    flex: 1,
  },
  headerCompact: {
    backgroundColor: riderUi.surface,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    ...riderUi.shadow,
  },
  headerCompactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 8,
  },
  courierNameCompact: {
    fontSize: 18,
    fontWeight: '800',
    color: riderUi.ink,
  },
  cashChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: riderUi.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: riderUi.accentBorder,
  },
  cashChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: riderUi.accent,
  },
  vistaToggle: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 3,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  vistaToggleBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  vistaToggleBtnActive: {
    backgroundColor: riderUi.accent,
  },
  vistaToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: riderUi.inkMuted,
  },
  vistaToggleTextActive: {
    color: '#fff',
  },
  mapStage: {
    flex: 1,
    position: 'relative',
    minHeight: 280,
  },
  quickLinksRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  quickLinkBtn: {
    flex: 1,
    backgroundColor: riderUi.surface,
    borderWidth: 1,
    borderColor: riderUi.accentBorder,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    ...riderUi.shadow,
  },
  quickLinkText: {
    color: riderUi.accent,
    fontWeight: '700',
    fontSize: 14,
  },
  idleHeaderWrap: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  header: {
    backgroundColor: riderUi.surface,
    paddingTop: 16,
    paddingBottom: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    ...riderUi.shadow,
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
    fontSize: 14,
    fontWeight: '500',
    color: riderUi.inkMuted,
  },
  courierName: {
    fontSize: 26,
    fontWeight: '800',
    color: riderUi.ink,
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
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    alignItems: 'center',
    marginBottom: 12,
    ...riderUi.shadow,
  },
  cashIconContainer: {
    backgroundColor: riderUi.accentSoft,
    padding: 10,
    borderRadius: 12,
    marginRight: 12,
  },
  cashInfo: {
    flex: 1,
  },
  cashLabel: {
    fontSize: 12,
    color: riderUi.inkMuted,
    fontWeight: '600',
  },
  cashAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: riderUi.ink,
  },
  updateCashBtn: {
    backgroundColor: riderUi.accent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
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
  historialSection: { marginBottom: 12 },
  historialToggle: { fontSize: 14, fontWeight: '600', color: '#667eea' },
  historialItem: { fontSize: 13, color: '#555', marginTop: 4, flex: 1 },
  settlementRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  settlementStatus: { fontSize: 11, fontWeight: '700', marginTop: 4 },
  settlementPending: { color: '#d97706' },
  settlementConfirmed: { color: '#059669' },
  settlementRejected: { color: '#dc2626' },
  pendingSettlementBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#fde68a',
  },
  pendingSettlementText: { flex: 1, fontSize: 13, color: '#92400e', fontWeight: '600' },
  awaitingMerchantBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fffbeb',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#fcd34d',
  },
  awaitingMerchantBannerText: { flex: 1, fontSize: 13, color: '#92400e', fontWeight: '700' },
  settlementRequiredBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fffbeb',
    borderBottomWidth: 1,
    borderBottomColor: '#fde68a',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  settlementRequiredText: { flex: 1, fontSize: 13, color: '#b45309', fontWeight: '600' },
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
    fontWeight: '800',
    color: riderUi.ink,
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  refreshText: {
    fontSize: 14,
    color: riderUi.inkMuted,
    marginLeft: 4,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  pedidoCard: {
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 16,
    marginBottom: 14,
    borderWidth: 2,
    ...riderUi.shadow,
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
  pedidoHeaderBadges: {
    alignItems: 'flex-end',
    gap: 6,
  },
  pendingChip: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fcd34d',
  },
  pendingChipText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#92400e',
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
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '700',
    color: riderUi.inkMuted,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 14,
    color: riderUi.inkSoft,
    textAlign: 'center',
    lineHeight: 20,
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
    backgroundColor: riderUi.accent,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  iniciarBtnText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  completarBtn: {
    flex: 1,
    backgroundColor: riderUi.success,
    paddingVertical: 12,
    borderRadius: 10,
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
  modalBody: {
    flex: 1,
  },
  modalHeader: {
    backgroundColor: 'white',
    paddingTop: 12,
    paddingBottom: 12,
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
    marginTop: 8,
    marginBottom: 8,
    borderRadius: 12,
    padding: 10,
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
    flex: 0.58,
    minHeight: 240,
    maxHeight: '58%',
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  locationDetails: {
    flex: 1,
  },
  locationDetailsContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
    flexGrow: 1,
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
