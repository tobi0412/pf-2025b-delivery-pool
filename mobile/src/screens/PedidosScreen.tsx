import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { PedidoResponse, EstadoPedido } from '../types/pedido';
import { pedidosApi } from '../services/api.service';
import websocketService from '../services/websocket.service';

export default function PedidosScreen() {
  const [pedidos, setPedidos] = useState<PedidoResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    cargarPedidos();

    // Conectar al WebSocket
    websocketService.connect((nuevoPedido) => {
      console.log('Nuevo pedido recibido:', nuevoPedido);
      
      if (nuevoPedido.estado === EstadoPedido.PENDIENTE) {
        // Agregar nuevo pedido
        setPedidos((prev) => {
          const existe = prev.some(p => p.id === nuevoPedido.id);
          if (existe) {
            return prev.map(p => p.id === nuevoPedido.id ? nuevoPedido : p);
          }
          return [nuevoPedido, ...prev];
        });
      } else {
        // Actualizar pedido existente
        setPedidos((prev) =>
          prev.map((p) => (p.id === nuevoPedido.id ? nuevoPedido : p))
        );
      }
    });

    setConnected(true);

    return () => {
      websocketService.disconnect();
    };
  }, []);

  const cargarPedidos = async () => {
    try {
      setLoading(true);
      const data = await pedidosApi.obtenerPendientes();
      setPedidos(data);
    } catch (error) {
      console.error('Error al cargar pedidos:', error);
      Alert.alert('Error', 'No se pudieron cargar los pedidos');
    } finally {
      setLoading(false);
    }
  };

  const aceptarPedido = async (pedidoId: number) => {
    try {
      await pedidosApi.actualizarEstado(
        pedidoId,
        EstadoPedido.ASIGNADO,
        1 // ID del repartidor (hardcoded para demo)
      );
      Alert.alert('Éxito', 'Pedido aceptado');
    } catch (error) {
      console.error('Error al aceptar pedido:', error);
      Alert.alert('Error', 'No se pudo aceptar el pedido');
    }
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
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🚚 DeliveryPool</Text>
        <Text style={styles.headerSubtitle}>Pedidos Disponibles</Text>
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
      </View>

      <FlatList
        data={pedidos.filter(p => p.estado === EstadoPedido.PENDIENTE)}
        renderItem={renderPedido}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={cargarPedidos} />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>
              No hay pedidos pendientes
            </Text>
            <Text style={styles.emptySubtext}>
              Los nuevos pedidos aparecerán aquí
            </Text>
          </View>
        }
      />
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
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 5,
  },
  headerSubtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 10,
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
});

