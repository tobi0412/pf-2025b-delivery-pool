import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Switch, ScrollView, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LineIcon from '../components/LineIcon';
import { PedidoResponse, OrderStatus, OrderStatusType, pedidoAmount } from '../types/pedido';
import { pedidosApi } from '../services/api.service';
import { subscribeDeliveryPool } from '../services/supabase-realtime.service';
import { repartidorApi } from '../services/repartidor.service';
import { useAuth } from '../contexts/AuthContext';

// TODO: Esto debería venir de un sistema de autenticación/almacenamiento local
// Por ahora se usa un ID hardcodeado para desarrollo
const REPARTIDOR_ID = 1; // Cambiar por el ID real del repartidor autenticado
const REPARTIDOR_NOMBRE = 'Juan Pérez'; // Cambiar por el nombre real del repartidor

interface CashSummary {
  current: number;
  limit: number;
}

const HomeScreen = () => {
  const { repartidor: repartidorAuth } = useAuth();
  const enPoolCooperativo =
    repartidorAuth?.pool_id != null && repartidorAuth.pool_id !== undefined;
  const [isAvailable, setIsAvailable] = useState(false);
  const [currentView, setCurrentView] = useState<'dashboard' | 'orderDetail'>('dashboard');
  const [activeOrder, setActiveOrder] = useState<PedidoResponse | null>(null);
  const [pendingOrders, setPendingOrders] = useState<PedidoResponse[]>([]);
  const [assignedOrders, setAssignedOrders] = useState<PedidoResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [cashSummary, setCashSummary] = useState<CashSummary>({ current: 0, limit: 500000 });
  const [realtimeReady, setRealtimeReady] = useState(false);

  useEffect(() => {
    cargarDatosIniciales();
    setRealtimeReady(!!process.env.EXPO_PUBLIC_SUPABASE_URL && !!process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
    const unsubscribe = subscribeDeliveryPool(() => {
      void cargarDatosIniciales();
    });
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (isAvailable) {
      cargarPedidosPendientes();
    } else {
      cargarPedidosAsignados();
    }
  }, [isAvailable]);

  const cargarDatosIniciales = async () => {
    try {
      setLoading(true);
      try {
        const saldo = await repartidorApi.obtenerSaldoEfectivo(REPARTIDOR_ID);
        setCashSummary({
          current: Number(saldo.current_cash_amount),
          limit: Number(saldo.cash_limit),
        });
      } catch {
        // Sin backend o endpoint: mantener valores por defecto
      }
      // Cargar pedidos asignados al repartidor
      const pedidosAsignados = await pedidosApi.obtenerPorRepartidor(REPARTIDOR_ID);
      setAssignedOrders(pedidosAsignados);
      
      // Si hay pedidos asignados, el repartidor está ocupado
      const tienePedidosActivos = pedidosAsignados.some(
        p => p.status === OrderStatus.ASSIGNED || p.status === OrderStatus.IN_TRAVEL
      );
      setIsAvailable(!tienePedidosActivos);
    } catch (error) {
      console.error('Error al cargar datos iniciales:', error);
      Alert.alert('Error', 'No se pudieron cargar los datos');
    } finally {
      setLoading(false);
    }
  };

  const cargarPedidosPendientes = async () => {
    try {
      const pedidos = await pedidosApi.obtenerPendientes();
      setPendingOrders(pedidos);
    } catch (error) {
      console.error('Error al cargar pedidos pendientes:', error);
    }
  };

  const cargarPedidosAsignados = async () => {
    try {
      const pedidos = await pedidosApi.obtenerPorRepartidor(REPARTIDOR_ID);
      setAssignedOrders(pedidos);
    } catch (error) {
      console.error('Error al cargar pedidos asignados:', error);
    }
  };

  const handleToggleAvailability = async (value: boolean) => {
    try {
      await repartidorApi.patchAvailability(REPARTIDOR_ID, value);
    } catch (e) {
      console.error('Error actualizando disponibilidad:', e);
      Alert.alert('Error', 'No se pudo actualizar la disponibilidad en el servidor');
      return;
    }
    setIsAvailable(value);
    
    if (value) {
      // Al volverse disponible, cargar pedidos pendientes
      await cargarPedidosPendientes();
    } else {
      // Al volverse ocupado, cargar pedidos asignados
      await cargarPedidosAsignados();
    }
  };

  const handleOrderAction = async (orderId: number, action: 'accept' | 'reject') => {
    try {
      if (action === 'accept') {
        // Aceptar pedido
        const pedidoActualizado = await pedidosApi.asignarRepartidor(
          orderId,
          REPARTIDOR_ID
        );
        
        setActiveOrder(pedidoActualizado);
        setCurrentView('orderDetail');
        
        // Remover de pendientes y agregar a asignados
        setPendingOrders((prev) => prev.filter(p => p.id !== orderId));
        setAssignedOrders((prev) => {
          const existe = prev.some(p => p.id === orderId);
          if (existe) {
            return prev.map(p => p.id === orderId ? pedidoActualizado : p);
          }
          return [pedidoActualizado, ...prev];
        });
        
        // Cambiar a ocupado
        setIsAvailable(false);
        
        Alert.alert('Éxito', 'Pedido aceptado correctamente');
      } else {
        // Rechazar pedido
        setPendingOrders((prev) => prev.filter(p => p.id !== orderId));
        Alert.alert('Pedido rechazado', 'El pedido ha sido rechazado');
      }
    } catch (error) {
      console.error(`Error al ${action === 'accept' ? 'aceptar' : 'rechazar'} pedido:`, error);
      Alert.alert('Error', `No se pudo ${action === 'accept' ? 'aceptar' : 'rechazar'} el pedido`);
    }
  };

  const handleUpdateOrderStatus = async (newStatus: OrderStatusType) => {
    if (!activeOrder) return;

    try {
      const pedidoActualizado = await pedidosApi.actualizarEstado(
        activeOrder.id,
        newStatus
      );
      
      setActiveOrder(pedidoActualizado);
      setAssignedOrders((prev) =>
        prev.map((p) => (p.id === pedidoActualizado.id ? pedidoActualizado : p))
      );

      if (newStatus === OrderStatus.DELIVERED) {
        try {
          const saldo = await repartidorApi.obtenerSaldoEfectivo(REPARTIDOR_ID);
          setCashSummary({
            current: Number(saldo.current_cash_amount),
            limit: Number(saldo.cash_limit),
          });
        } catch {
          const montoRecogido = pedidoAmount(activeOrder);
          setCashSummary((prev) => ({
            ...prev,
            current: prev.current + montoRecogido,
          }));
        }
        
        Alert.alert('Éxito', 'Pedido entregado correctamente', [
          {
            text: 'OK',
            onPress: () => {
              setCurrentView('dashboard');
              setActiveOrder(null);
              setIsAvailable(true);
            }
          }
        ]);
      } else {
        Alert.alert('Éxito', 'Estado del pedido actualizado');
      }
    } catch (error) {
      console.error('Error al actualizar estado del pedido:', error);
      Alert.alert('Error', 'No se pudo actualizar el estado del pedido');
    }
  };

  const formatCurrency = (amount: number): string => {
    return `$${amount.toFixed(2)}`;
  };

  const renderDashboard = () => {
    if (loading) {
      return (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#FFC107" />
          <Text style={styles.loadingText}>Cargando...</Text>
        </View>
      );
    }

    const currentPendingOrder = pendingOrders.length > 0 ? pendingOrders[0] : null;

    return (
      <ScrollView 
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.avatar}>
              <LineIcon name="lni-user" size={32} color="#374151" />
            </View>
            <View style={styles.headerInfo}>
              <Text style={styles.headerName}>{REPARTIDOR_NOMBRE}</Text>
              <Text style={styles.headerRole}>Repartidor</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.logoutButton}>
            <LineIcon name="lni-exit" size={24} color="#005C4C" />
          </TouchableOpacity>
        </View>

        {/* Availability Toggle */}
        <View style={styles.card}>
          <View style={styles.availabilityRow}>
            <View style={styles.availabilityInfo}>
              <Text style={styles.availabilityText}>
                Estado: {isAvailable ? 'Disponible' : 'Ocupado'}
              </Text>
              {realtimeReady && (
                <View style={styles.statusRow}>
                  <View style={styles.statusDot} />
                  <Text style={styles.statusText}>Realtime (Supabase)</Text>
                </View>
              )}
            </View>
            <Switch
              value={isAvailable}
              onValueChange={handleToggleAvailability}
              trackColor={{ false: '#E5E7EB', true: '#FFC107' }}
              thumbColor={isAvailable ? '#FFC107' : '#F4F4F5'}
            />
          </View>
        </View>

        {/* Order Status */}
        {isAvailable ? (
          currentPendingOrder ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {enPoolCooperativo ? 'Pedido pendiente (pool)' : 'Nuevo Pedido Asignado'}
              </Text>
              <View style={styles.infoRow}>
                <LineIcon name="lni-store" size={20} color="#0D47A1" style={styles.icon} />
                <Text style={styles.infoText}>{currentPendingOrder.business.name}</Text>
              </View>
              <View style={styles.infoRow}>
                <LineIcon name="lni-map-marker" size={16} color="#0D47A1" style={styles.icon} />
                <Text style={styles.infoSubtext}>{currentPendingOrder.business.address}</Text>
              </View>
              <View style={styles.infoRow}>
                <LineIcon name="lni-map-marker" size={16} color="#0D47A1" style={styles.icon} />
                <Text style={styles.infoSubtext}>{currentPendingOrder.destination_address}</Text>
              </View>
              {enPoolCooperativo ? (
                <Text style={styles.poolHint}>
                  La asignación es automática; no podés aceptar ni rechazar pedidos del pool.
                </Text>
              ) : (
                <View style={styles.buttonRow}>
                  <TouchableOpacity
                    style={[styles.button, styles.rejectButton]}
                    onPress={() => handleOrderAction(currentPendingOrder.id, 'reject')}
                  >
                    <Text style={styles.buttonText}>Rechazar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.button, styles.acceptButton]}
                    onPress={() => handleOrderAction(currentPendingOrder.id, 'accept')}
                  >
                    <Text style={styles.acceptButtonText}>Aceptar</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ) : (
            <View style={[styles.card, styles.emptyCard]}>
              <LineIcon name="lni-package" size={48} color="#0D47A1" />
              <Text style={styles.emptyTitle}>Esperando pedidos</Text>
              <Text style={styles.emptyText}>
                Estás disponible para recibir nuevos pedidos. Los nuevos pedidos aparecerán aquí.
              </Text>
            </View>
          )
        ) : (
          <View style={[styles.card, styles.emptyCard]}>
            <LineIcon name="lni-user-alt" size={48} color="#0D47A1" />
            <Text style={styles.emptyTitle}>Modo Ocupado</Text>
            <Text style={styles.emptyText}>
              Cambia tu estado a "Disponible" para comenzar a recibir pedidos.
            </Text>
            {assignedOrders.length > 0 && (
              <TouchableOpacity
                style={styles.viewOrderButton}
                onPress={() => {
                  const pedidoActivo = assignedOrders.find(
                    p => p.status === OrderStatus.ASSIGNED || p.status === OrderStatus.IN_TRAVEL
                  );
                  if (pedidoActivo) {
                    setActiveOrder(pedidoActivo);
                    setCurrentView('orderDetail');
                  }
                }}
              >
                <Text style={styles.viewOrderButtonText}>Ver Pedido Activo</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Cash Summary */}
        <View style={styles.card}>
          <View style={styles.cashHeader}>
            <Text style={styles.cashTitle}>Efectivo en mano</Text>
            <LineIcon name="lni-wallet" size={24} color="#0D47A1" />
          </View>
          <Text style={styles.cashAmount}>
            {formatCurrency(cashSummary.current)}
          </Text>
          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                { width: `${(cashSummary.current / cashSummary.limit) * 100}%` }
              ]}
            />
          </View>
          <View style={styles.progressLabels}>
            <Text style={styles.progressLabel}>$0</Text>
            <Text style={styles.progressLabel}>Tope: {formatCurrency(cashSummary.limit)}</Text>
          </View>
          <Text style={styles.progressText}>
            Has alcanzado el {Math.round((cashSummary.current / cashSummary.limit) * 100)}% de tu tope de efectivo
          </Text>
        </View>
      </ScrollView>
    );
  };

  const renderOrderDetail = () => {
    if (!activeOrder) {
      return (
        <View style={styles.loadingContainer}>
          <Text style={styles.errorText}>No hay pedido activo</Text>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => setCurrentView('dashboard')}
          >
            <Text style={styles.backButtonText}>Volver</Text>
          </TouchableOpacity>
        </View>
      );
    }

    const items = activeOrder.description.split(',').map(item => item.trim());

    return (
      <View style={styles.container}>
        <View style={styles.detailHeader}>
          <TouchableOpacity
            onPress={() => setCurrentView('dashboard')}
            style={styles.backButton}
          >
            <View style={styles.backLinkRow}>
              <LineIcon name="lni-arrow-left" size={16} color="#005C4C" />
              <Text style={styles.backLink}>Volver</Text>
            </View>
          </TouchableOpacity>
          <Text style={styles.detailTitle}>Pedido #{activeOrder.id}</Text>
        </View>

        <ScrollView 
          style={styles.detailContent}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Detalles del Pedido</Text>
            <View style={styles.detailSection}>
              <Text style={styles.detailLabel}>Restaurante:</Text>
              <Text style={styles.detailValue}>{activeOrder.business.name}</Text>
            </View>
            <View style={styles.detailSection}>
              <Text style={styles.detailLabel}>Dirección del Restaurante:</Text>
              <Text style={styles.detailValue}>{activeOrder.business.address}</Text>
            </View>
            <View style={styles.detailSection}>
              <Text style={styles.detailLabel}>Dirección del Cliente:</Text>
              <Text style={styles.detailValue}>{activeOrder.destination_address}</Text>
            </View>
            <View style={styles.detailSection}>
              <Text style={styles.detailLabel}>Productos:</Text>
              {items.map((item, index) => (
                <View key={index} style={styles.productItemRow}>
                  <LineIcon name="lni-dot-circle" size={6} color="#374151" style={styles.bulletIcon} />
                  <Text style={styles.detailValue}>{item}</Text>
                </View>
              ))}
            </View>
            {activeOrder.notes && (
              <View style={styles.detailSection}>
                <Text style={styles.detailLabel}>Notas:</Text>
                <Text style={styles.detailValue}>{activeOrder.notes}</Text>
              </View>
            )}
            <View style={styles.totalRow}>
              <Text style={styles.detailLabel}>Total:</Text>
              <Text style={styles.totalAmount}>{formatCurrency(pedidoAmount(activeOrder))}</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Efectivo a Recoger</Text>
            <Text style={styles.cashToCollect}>
              {formatCurrency(pedidoAmount(activeOrder))}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Progreso del Pedido</Text>
            
            {activeOrder.status === OrderStatus.ASSIGNED && (
              <TouchableOpacity
                style={[styles.statusButton, styles.activeStatusButton]}
                onPress={() => handleUpdateOrderStatus(OrderStatus.IN_TRAVEL)}
              >
                <Text style={styles.statusButtonText}>Llegué al Comercio - Retirar Pedido</Text>
              </TouchableOpacity>
            )}

            {activeOrder.status === OrderStatus.IN_TRAVEL && (
              <>
                <View style={[styles.statusButton, styles.inactiveStatusButton]}>
                  <View style={styles.completedStatusRow}>
                    <LineIcon name="lni-checkmark-circle" size={20} color="#007A5E" />
                    <Text style={styles.inactiveStatusButtonText}>Llegué al Comercio</Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={[styles.statusButton, styles.activeStatusButton]}
                  onPress={() => handleUpdateOrderStatus(OrderStatus.DELIVERED)}
                >
                  <Text style={styles.statusButtonText}>Llegué al Cliente - Entregar Pedido</Text>
                </TouchableOpacity>
              </>
            )}

            {activeOrder.status === OrderStatus.DELIVERED && (
              <>
                <View style={[styles.statusButton, styles.inactiveStatusButton]}>
                  <View style={styles.completedStatusRow}>
                    <LineIcon name="lni-checkmark-circle" size={20} color="#007A5E" />
                    <Text style={styles.inactiveStatusButtonText}>Llegué al Comercio</Text>
                  </View>
                </View>
                <View style={[styles.statusButton, styles.inactiveStatusButton]}>
                  <View style={styles.completedStatusRow}>
                    <LineIcon name="lni-checkmark-circle" size={20} color="#007A5E" />
                    <Text style={styles.inactiveStatusButtonText}>En Camino</Text>
                  </View>
                </View>
                <View style={[styles.statusButton, styles.inactiveStatusButton]}>
                  <View style={styles.completedStatusRow}>
                    <LineIcon name="lni-checkmark-circle" size={20} color="#007A5E" />
                    <Text style={styles.inactiveStatusButtonText}>Pedido Entregado</Text>
                  </View>
                </View>
              </>
            )}
          </View>
        </ScrollView>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        {currentView === 'dashboard' ? renderDashboard() : renderOrderDetail()}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  scrollContent: {
    paddingTop: 8,
    paddingBottom: 24,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#F9FAFB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#111827',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
    marginTop: 8,
    paddingHorizontal: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: '#E5E7EB',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#9CA3AF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 32,
  },
  headerInfo: {
    marginLeft: 12,
  },
  headerName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
  },
  headerRole: {
    fontSize: 14,
    color: '#374151',
  },
  logoutButton: {
    padding: 8,
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    marginHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 12,
  },
  availabilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  availabilityInfo: {
    flex: 1,
  },
  availabilityText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0D47A1',
    marginRight: 8,
  },
  statusText: {
    fontSize: 12,
    color: '#374151',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  icon: {
    marginRight: 8,
  },
  infoText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  infoSubtext: {
    fontSize: 14,
    color: '#374151',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  button: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  rejectButton: {
    backgroundColor: '#EF4444',
    marginRight: 8,
  },
  acceptButton: {
    backgroundColor: '#FFC107',
    marginLeft: 8,
  },
  buttonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 16,
  },
  acceptButtonText: {
    color: '#111827',
    fontWeight: 'bold',
    fontSize: 16,
  },
  poolHint: {
    marginTop: 16,
    fontSize: 14,
    color: '#1e40af',
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    marginTop: 16,
  },
  emptyText: {
    color: '#374151',
    textAlign: 'center',
    marginTop: 8,
  },
  viewOrderButton: {
    marginTop: 16,
    backgroundColor: '#FFC107',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  viewOrderButtonText: {
    color: '#111827',
    fontWeight: 'bold',
  },
  cashHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cashTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },
  cashAmount: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 8,
  },
  progressBar: {
    width: '100%',
    height: 10,
    backgroundColor: '#E5E7EB',
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FFC107',
    borderRadius: 5,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  progressLabel: {
    fontSize: 12,
    color: '#374151',
  },
  progressText: {
    fontSize: 12,
    color: '#374151',
    marginTop: 8,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    marginTop: 8,
    paddingHorizontal: 16,
  },
  backButton: {
    marginRight: 12,
  },
  backLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backLink: {
    color: '#005C4C',
    fontWeight: 'bold',
    fontSize: 16,
    marginLeft: 4,
  },
  detailTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
  },
  detailContent: {
    flex: 1,
  },
  detailSection: {
    marginBottom: 12,
  },
  detailLabel: {
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  detailValue: {
    color: '#374151',
    fontSize: 14,
  },
  productItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  bulletIcon: {
    marginRight: 8,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  totalAmount: {
    fontWeight: 'bold',
    fontSize: 18,
    color: '#111827',
  },
  cashToCollect: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0D47A1',
    textAlign: 'center',
  },
  statusButton: {
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 8,
  },
  activeStatusButton: {
    backgroundColor: '#FFC107',
  },
  inactiveStatusButton: {
    backgroundColor: '#D1D5DB',
  },
  statusButtonText: {
    color: '#111827',
    fontWeight: 'bold',
    textAlign: 'center',
  },
  inactiveStatusButtonText: {
    color: '#374151',
    fontWeight: 'bold',
    textAlign: 'center',
    marginLeft: 8,
  },
  completedStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    color: '#111827',
    fontSize: 16,
  },
  backButtonText: {
    color: 'white',
    fontWeight: 'bold',
  },
});

export default HomeScreen;
