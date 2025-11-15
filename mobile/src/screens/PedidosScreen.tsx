import React, { useEffect, useState, useRef } from 'react';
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
} from 'react-native';
import { PedidoResponse, EstadoPedido } from '../types/pedido';
import { pedidosApi } from '../services/api.service';
import websocketService from '../services/websocket.service';
import { efectivoService } from '../services/efectivo.service';
import { repartidorApi } from '../services/repartidor.service';
import { useAuth } from '../contexts/AuthContext';
import PedidoMapView from '../components/PedidoMapView';

export default function PedidosScreen() {
  const { repartidor, cerrarSesion, recargarRepartidor } = useAuth();
  const recargarRepartidorRef = useRef(recargarRepartidor);
  const [pedidos, setPedidos] = useState<PedidoResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [mostrarMapa, setMostrarMapa] = useState(false);
  const [pedidoSeleccionado, setPedidoSeleccionado] = useState<PedidoResponse | null>(null);
  const [mostrarModalEfectivo, setMostrarModalEfectivo] = useState(false);
  const [nuevoMontoEfectivo, setNuevoMontoEfectivo] = useState('');

  // Mantener la referencia actualizada de recargarRepartidor
  useEffect(() => {
    recargarRepartidorRef.current = recargarRepartidor;
  }, [recargarRepartidor]);

  useEffect(() => {
    if (repartidor) {
      cargarPedidos();
    }

    // Conectar al WebSocket
    // Usamos una referencia al repartidor actual para evitar problemas de closure
    const repartidorIdActual = repartidor?.id;
    
    websocketService.connect((nuevoPedido) => {
      console.log('Nuevo pedido recibido:', nuevoPedido);
      
      if (!repartidorIdActual) return;
      
      // Si el pedido fue entregado por este repartidor, recargar el repartidor
      // para actualizar el efectivo en la UI
      const esPedidoEntregado = nuevoPedido.estado === EstadoPedido.ENTREGADO &&
                                nuevoPedido.repartidor?.id === repartidorIdActual;
      if (esPedidoEntregado) {
        console.log('📦 WebSocket: Pedido entregado, recargando repartidor...');
        // Añadir un pequeño delay para asegurar que el backend haya completado todas las transacciones
        setTimeout(() => {
          // Usar la referencia para tener siempre la versión más reciente
          recargarRepartidorRef.current().catch(err => 
            console.error('❌ Error recargando repartidor desde WebSocket:', err)
          );
        }, 500);
      }
      
      // Mostrar pedidos PENDIENTE o pedidos asignados a este repartidor
      const esPedidoPendiente = nuevoPedido.estado === EstadoPedido.PENDIENTE;
      const esPedidoAsignado = (nuevoPedido.estado === EstadoPedido.ASIGNADO || 
                                nuevoPedido.estado === EstadoPedido.EN_CAMINO) &&
                                nuevoPedido.repartidor?.id === repartidorIdActual;
      
      if (esPedidoPendiente || esPedidoAsignado) {
        // Agregar o actualizar pedido
        setPedidos((prev) => {
          const existe = prev.some(p => p.id === nuevoPedido.id);
          if (existe) {
            return prev.map(p => p.id === nuevoPedido.id ? nuevoPedido : p);
          }
          return [nuevoPedido, ...prev];
        });
      } else {
        // Si el pedido cambió de estado y ya no es relevante, removerlo
        setPedidos((prev) =>
          prev.filter((p) => p.id !== nuevoPedido.id)
        );
      }
    });

    setConnected(true);

    return () => {
      websocketService.disconnect();
    };
  }, [repartidor]);

  const cargarPedidos = async () => {
    if (!repartidor) return;
    
    try {
      setLoading(true);
      // Cargar pedidos pendientes y pedidos asignados al repartidor
      const [pedidosPendientes, pedidosAsignados] = await Promise.all([
        pedidosApi.obtenerPendientes(),
        pedidosApi.obtenerPorRepartidor(repartidor.id)
      ]);
      
      // Combinar ambos tipos de pedidos
      const todosLosPedidos = [...pedidosPendientes, ...pedidosAsignados];
      // Eliminar duplicados por ID
      const pedidosUnicos = todosLosPedidos.filter((pedido, index, self) =>
        index === self.findIndex((p) => p.id === pedido.id)
      );
      setPedidos(pedidosUnicos);
    } catch (error) {
      console.error('Error al cargar pedidos:', error);
      Alert.alert('Error', 'No se pudieron cargar los pedidos');
    } finally {
      setLoading(false);
    }
  };

  const aceptarPedido = async (pedidoId: number) => {
    if (!repartidor) return;
    
    try {
      await pedidosApi.actualizarEstado(
        pedidoId,
        EstadoPedido.ASIGNADO,
        repartidor.id
      );
      // Recargar pedidos para actualizar la lista con el pedido ahora asignado
      await cargarPedidos();
      Alert.alert('Éxito', 'Pedido aceptado. Ahora puedes ver la ruta.');
    } catch (error) {
      console.error('Error al aceptar pedido:', error);
      Alert.alert('Error', 'No se pudo aceptar el pedido');
    }
  };

  const iniciarEntrega = async (pedidoId: number) => {
    if (!repartidor) return;
    
    try {
      await pedidosApi.actualizarEstado(
        pedidoId,
        EstadoPedido.EN_CAMINO,
        repartidor.id
      );
      Alert.alert('Éxito', 'Entrega iniciada. ¡En camino!');
    } catch (error) {
      console.error('Error al iniciar entrega:', error);
      Alert.alert('Error', 'No se pudo iniciar la entrega');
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
                EstadoPedido.ENTREGADO,
                repartidor!.id
              );
              console.log('📦 Pedido entregado:', pedidoEntregado);
              
              // Recargar el repartidor para actualizar el efectivo en la UI
              console.log('🔄 Recargando repartidor después de entrega...');
              await recargarRepartidor();
              
              // Recargar pedidos para actualizar la lista
              await cargarPedidos();
              Alert.alert('Éxito', '¡Pedido entregado con éxito!');
              setMostrarMapa(false);
              setPedidoSeleccionado(null);
            } catch (error) {
              console.error('Error al completar entrega:', error);
              Alert.alert('Error', 'No se pudo completar la entrega');
            }
          },
        },
      ]
    );
  };

  const handleCerrarSesion = () => {
    Alert.alert(
      'Cambiar de repartidor',
      '¿Deseas cambiar de cuenta?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Cambiar',
          onPress: async () => {
            await cerrarSesion();
          },
        },
      ]
    );
  };

  const handleActualizarEfectivo = async () => {
    if (!repartidor) return;
    
    try {
      // Obtener el valor actualizado directamente del backend
      const repartidorActualizado = await repartidorApi.obtenerPorId(repartidor.id);
      const efectivoActual = repartidorActualizado.efectivoEnMano ?? 0;
      setNuevoMontoEfectivo(efectivoActual.toString());
      setMostrarModalEfectivo(true);
      // Actualizar el estado del contexto también
      await recargarRepartidor();
    } catch (error) {
      console.error('Error al obtener repartidor actualizado:', error);
      // Si falla, usar el valor actual del estado
      const efectivoActual = repartidor.efectivoEnMano ?? 0;
      setNuevoMontoEfectivo(efectivoActual.toString());
      setMostrarModalEfectivo(true);
    }
  };

  const confirmarActualizarEfectivo = async () => {
    if (!repartidor || !nuevoMontoEfectivo) {
      Alert.alert('Error', 'Ingresa un monto válido');
      return;
    }
    
    const monto = parseFloat(nuevoMontoEfectivo);
    if (isNaN(monto) || monto < 0) {
      Alert.alert('Error', 'Ingresa un monto válido (mayor o igual a 0)');
      return;
    }

    try {
      await efectivoService.actualizarEfectivo(repartidor.id, monto);
      await recargarRepartidor();
      setMostrarModalEfectivo(false);
      Alert.alert('Éxito', `Efectivo actualizado a $${monto.toFixed(2)}`);
    } catch (error) {
      console.error('Error al actualizar efectivo:', error);
      Alert.alert('Error', 'No se pudo actualizar el efectivo');
    }
  };

  const verMapa = (pedido: PedidoResponse) => {
    setPedidoSeleccionado(pedido);
    setMostrarMapa(true);
  };

  const cerrarMapa = () => {
    setMostrarMapa(false);
    setPedidoSeleccionado(null);
  };

  const getEstadoColor = (estado: string) => {
    const colores: Record<string, string> = {
      PENDIENTE: '#ff9800',
      ASIGNADO: '#2196f3',
      EN_CAMINO: '#9c27b0',
      ENTREGADO: '#4caf50',
      CANCELADO: '#f44336',
    };
    return colores[estado] || '#666';
  };

  const renderPedido = ({ item }: { item: PedidoResponse }) => (
    <View style={styles.pedidoCard}>
      <View style={styles.pedidoHeader}>
        <Text style={styles.pedidoId}>#{item.id}</Text>
        <View
          style={[
            styles.estadoBadge,
            { backgroundColor: getEstadoColor(item.estado) },
          ]}
        >
          <Text style={styles.estadoText}>{item.estado}</Text>
        </View>
      </View>

      <Text style={styles.descripcion}>{item.descripcion}</Text>

      <View style={styles.infoRow}>
        <Text style={styles.label}>🏪 Comercio:</Text>
        <Text style={styles.value}>{item.comercio.nombre}</Text>
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.label}>📍 Destino:</Text>
        <Text style={styles.value}>{item.direccionDestino}</Text>
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.label}>💰 Monto:</Text>
        <Text style={styles.value}>${item.monto.toFixed(2)}</Text>
      </View>

      {item.notas && (
        <View style={styles.infoRow}>
          <Text style={styles.label}>📝 Notas:</Text>
          <Text style={styles.value}>{item.notas}</Text>
        </View>
      )}

      {item.estado === EstadoPedido.PENDIENTE && (
        <TouchableOpacity
          style={styles.aceptarBtn}
          onPress={() => aceptarPedido(item.id)}
        >
          <Text style={styles.aceptarBtnText}>✅ Aceptar Pedido</Text>
        </TouchableOpacity>
      )}

      {item.estado === EstadoPedido.ASIGNADO && (
        <View style={styles.accionesContainer}>
          <TouchableOpacity
            style={styles.mapaBtn}
            onPress={() => verMapa(item)}
          >
            <Text style={styles.mapaBtnText}>🗺️ Ver Ruta</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iniciarBtn}
            onPress={() => iniciarEntrega(item.id)}
          >
            <Text style={styles.iniciarBtnText}>🚚 Iniciar Entrega</Text>
          </TouchableOpacity>
        </View>
      )}

      {item.estado === EstadoPedido.EN_CAMINO && (
        <View style={styles.accionesContainer}>
          <TouchableOpacity
            style={styles.mapaBtn}
            onPress={() => verMapa(item)}
          >
            <Text style={styles.mapaBtnText}>🗺️ Ver Ruta</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.completarBtn}
            onPress={() => completarEntrega(item.id)}
          >
            <Text style={styles.completarBtnText}>✅ Entregado</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.headerLeft}>
            <Text style={styles.headerTitle}>🚚 DeliveryPool</Text>
            <Text style={styles.headerSubtitle}>
              {repartidor?.nombre} {repartidor?.apellido}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleCerrarSesion}
          >
            <Text style={styles.logoutButtonText}>Cambiar</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.statusContainer}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: connected ? '#4caf50' : '#f44336' },
            ]}
          />
          <Text style={styles.statusText}>
            {connected ? 'Conectado' : 'Desconectado'}
          </Text>
        </View>
        
        {/* Efectivo en mano */}
        <View style={styles.efectivoContainer}>
          <View style={styles.efectivoInfo}>
            <Text style={styles.efectivoLabel}>💵 Efectivo:</Text>
            <Text style={styles.efectivoMonto}>
              ${repartidor?.efectivoEnMano?.toFixed(2) || '0.00'}
            </Text>
            <Text style={styles.efectivoTope}>
              / ${repartidor?.topeEfectivo?.toFixed(2) || '0.00'}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.efectivoBtn}
            onPress={handleActualizarEfectivo}
          >
            <Text style={styles.efectivoBtnText}>Actualizar</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={pedidos.filter(
          (p) => {
            // Mostrar pedidos pendientes o pedidos asignados a este repartidor
            const esPendiente = p.estado === EstadoPedido.PENDIENTE;
            const esAsignado = (p.estado === EstadoPedido.ASIGNADO || 
                               p.estado === EstadoPedido.EN_CAMINO) &&
                               p.repartidor?.id === repartidor?.id;
            return esPendiente || esAsignado;
          }
        )}
        renderItem={renderPedido}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={cargarPedidos} />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>
              No hay pedidos activos
            </Text>
            <Text style={styles.emptySubtext}>
              Los nuevos pedidos aparecerán aquí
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
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>Ruta de Entrega</Text>
              <Text style={styles.modalSubtitle}>
                Pedido #{pedidoSeleccionado?.id}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.cerrarBtn}
              onPress={cerrarMapa}
            >
              <Text style={styles.cerrarBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {pedidoSeleccionado && (
            <>
              <View style={styles.mapContainer}>
                <PedidoMapView pedido={pedidoSeleccionado} />
              </View>

              <View style={styles.modalFooter}>
                <ScrollView style={styles.pedidoDetalles}>
                  <View style={styles.detalleRow}>
                    <Text style={styles.detalleLabel}>🏪 Recoger en:</Text>
                    <Text style={styles.detalleValue}>
                      {pedidoSeleccionado.comercio.nombre}
                    </Text>
                    <Text style={styles.detalleSubvalue}>
                      {pedidoSeleccionado.comercio.direccion}
                    </Text>
                  </View>

                  <View style={styles.detalleRow}>
                    <Text style={styles.detalleLabel}>🎯 Entregar en:</Text>
                    <Text style={styles.detalleValue}>
                      {pedidoSeleccionado.direccionDestino}
                    </Text>
                  </View>

                  <View style={styles.detalleRow}>
                    <Text style={styles.detalleLabel}>📝 Descripción:</Text>
                    <Text style={styles.detalleValue}>
                      {pedidoSeleccionado.descripcion}
                    </Text>
                  </View>

                  {pedidoSeleccionado.notas && (
                    <View style={styles.detalleRow}>
                      <Text style={styles.detalleLabel}>💬 Notas:</Text>
                      <Text style={styles.detalleValue}>
                        {pedidoSeleccionado.notas}
                      </Text>
                    </View>
                  )}
                </ScrollView>

                <View style={styles.modalAcciones}>
                  {pedidoSeleccionado.estado === EstadoPedido.ASIGNADO && (
                    <TouchableOpacity
                      style={styles.modalIniciarBtn}
                      onPress={() => {
                        iniciarEntrega(pedidoSeleccionado.id);
                        cerrarMapa();
                      }}
                    >
                      <Text style={styles.modalIniciarBtnText}>
                        🚚 Iniciar Entrega
                      </Text>
                    </TouchableOpacity>
                  )}

                  {pedidoSeleccionado.estado === EstadoPedido.EN_CAMINO && (
                    <TouchableOpacity
                      style={styles.modalCompletarBtn}
                      onPress={() => {
                        completarEntrega(pedidoSeleccionado.id);
                        cerrarMapa();
                      }}
                    >
                      <Text style={styles.modalCompletarBtnText}>
                        ✅ Marcar como Entregado
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </>
          )}
        </View>
      </Modal>

      {/* Modal para Actualizar Efectivo */}
      <Modal
        visible={mostrarModalEfectivo}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setMostrarModalEfectivo(false)}
      >
        <View style={styles.modalEfectivoOverlay}>
          <View style={styles.modalEfectivoContainer}>
            <View style={styles.modalEfectivoHeader}>
              <Text style={styles.modalEfectivoTitle}>Actualizar Efectivo</Text>
              <TouchableOpacity
                onPress={() => setMostrarModalEfectivo(false)}
                style={styles.modalEfectivoCerrar}
              >
                <Text style={styles.modalEfectivoCerrarText}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalEfectivoContent}>
              <Text style={styles.modalEfectivoInfo}>
                Efectivo actual: ${repartidor?.efectivoEnMano?.toFixed(2) || '0.00'}
              </Text>
              <Text style={styles.modalEfectivoInfo}>
                Tope: ${repartidor?.topeEfectivo?.toFixed(2) || '0.00'}
              </Text>

              <Text style={styles.modalEfectivoLabel}>Nuevo monto:</Text>
              <TextInput
                style={styles.modalEfectivoInput}
                value={nuevoMontoEfectivo}
                onChangeText={setNuevoMontoEfectivo}
                placeholder="0.00"
                keyboardType="decimal-pad"
                autoFocus={true}
              />

              <View style={styles.modalEfectivoButtons}>
                <TouchableOpacity
                  style={[styles.modalEfectivoButton, styles.modalEfectivoButtonCancel]}
                  onPress={() => setMostrarModalEfectivo(false)}
                >
                  <Text style={styles.modalEfectivoButtonCancelText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalEfectivoButton, styles.modalEfectivoButtonConfirm]}
                  onPress={confirmarActualizarEfectivo}
                >
                  <Text style={styles.modalEfectivoButtonConfirmText}>Actualizar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#667eea',
    paddingTop: 60,
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  headerLeft: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
  },
  headerSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
    marginTop: 2,
  },
  logoutButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  logoutButtonText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
  },
  efectivoContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginTop: 10,
  },
  efectivoInfo: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flex: 1,
  },
  efectivoLabel: {
    color: 'white',
    fontSize: 13,
    fontWeight: '600',
    marginRight: 8,
  },
  efectivoMonto: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 4,
  },
  efectivoTope: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    fontWeight: '500',
  },
  efectivoBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  efectivoBtnText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
  },
  listContent: {
    padding: 15,
  },
  pedidoCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 15,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  pedidoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  pedidoId: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#666',
  },
  estadoBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  estadoText: {
    color: 'white',
    fontSize: 11,
    fontWeight: 'bold',
  },
  descripcion: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
    width: 100,
  },
  value: {
    fontSize: 14,
    color: '#333',
    flex: 1,
  },
  aceptarBtn: {
    backgroundColor: '#4caf50',
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 12,
    alignItems: 'center',
  },
  aceptarBtnText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 18,
    color: '#999',
    marginBottom: 5,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#bbb',
  },
  accionesContainer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  mapaBtn: {
    flex: 1,
    backgroundColor: '#2196f3',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  mapaBtnText: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
  },
  iniciarBtn: {
    flex: 1,
    backgroundColor: '#9c27b0',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  iniciarBtnText: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
  },
  completarBtn: {
    flex: 1,
    backgroundColor: '#4caf50',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  completarBtnText: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'white',
  },
  modalHeader: {
    backgroundColor: '#667eea',
    paddingTop: 50,
    paddingBottom: 15,
    paddingHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
  },
  modalSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
    marginTop: 2,
  },
  cerrarBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cerrarBtnText: {
    color: 'white',
    fontSize: 24,
    fontWeight: 'bold',
  },
  mapContainer: {
    flex: 1,
  },
  modalFooter: {
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  pedidoDetalles: {
    maxHeight: 180,
    paddingHorizontal: 20,
    paddingTop: 15,
  },
  detalleRow: {
    marginBottom: 12,
  },
  detalleLabel: {
    fontSize: 12,
    color: '#666',
    fontWeight: '600',
    marginBottom: 4,
  },
  detalleValue: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
  },
  detalleSubvalue: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  modalAcciones: {
    padding: 20,
    paddingTop: 10,
  },
  modalIniciarBtn: {
    backgroundColor: '#9c27b0',
    paddingVertical: 15,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalIniciarBtnText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalCompletarBtn: {
    backgroundColor: '#4caf50',
    paddingVertical: 15,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalCompletarBtnText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalEfectivoOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalEfectivoContainer: {
    backgroundColor: 'white',
    borderRadius: 20,
    width: '85%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  modalEfectivoHeader: {
    backgroundColor: '#667eea',
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalEfectivoTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'white',
  },
  modalEfectivoCerrar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalEfectivoCerrarText: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
  },
  modalEfectivoContent: {
    padding: 20,
  },
  modalEfectivoInfo: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  modalEfectivoLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginTop: 16,
    marginBottom: 8,
  },
  modalEfectivoInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#f9f9f9',
    marginBottom: 20,
  },
  modalEfectivoButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  modalEfectivoButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalEfectivoButtonCancel: {
    backgroundColor: '#e0e0e0',
  },
  modalEfectivoButtonCancelText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  modalEfectivoButtonConfirm: {
    backgroundColor: '#667eea',
  },
  modalEfectivoButtonConfirmText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

