import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { RepartidorResponse } from '../types/repartidor';
import { repartidorApi } from '../services/repartidor.service';
import { useAuth } from '../contexts/AuthContext';

export default function SelectRepartidorScreen() {
  const [repartidores, setRepartidores] = useState<RepartidorResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const { seleccionarRepartidor } = useAuth();

  useEffect(() => {
    cargarRepartidores();
  }, []);

  const cargarRepartidores = async () => {
    try {
      setLoading(true);
      // Obtener TODOS los repartidores, no solo los disponibles
      const data = await repartidorApi.obtenerTodos();
      setRepartidores(data);
    } catch (error) {
      console.error('Error al cargar repartidores:', error);
      Alert.alert('Error', 'No se pudieron cargar los repartidores');
    } finally {
      setLoading(false);
    }
  };

  const handleSeleccionarRepartidor = async (repartidor: RepartidorResponse) => {
    try {
      await seleccionarRepartidor(repartidor);
      // La navegación se manejará automáticamente en App.tsx
    } catch (error) {
      Alert.alert('Error', 'No se pudo seleccionar el repartidor');
    }
  };

  const getVehiculoIcon = (tipoVehiculo: string) => {
    switch (tipoVehiculo) {
      case 'MOTO':
        return '🏍️';
      case 'AUTO':
        return '🚗';
      case 'BICICLETA':
        return '🚲';
      case 'A_PIE':
        return '🚶';
      default:
        return '🚚';
    }
  };

  const renderRepartidor = ({ item }: { item: RepartidorResponse }) => (
    <TouchableOpacity
      style={styles.repartidorCard}
      onPress={() => handleSeleccionarRepartidor(item)}
    >
      <View style={styles.avatarContainer}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {item.nombre.charAt(0)}{item.apellido.charAt(0)}
          </Text>
        </View>
        <View style={styles.vehiculoIcon}>
          <Text style={styles.vehiculoIconText}>
            {getVehiculoIcon(item.tipoVehiculo)}
          </Text>
        </View>
      </View>

      <View style={styles.repartidorInfo}>
        <Text style={styles.repartidorNombre}>
          {item.nombre} {item.apellido}
        </Text>
        <Text style={styles.repartidorDetalle}>
          {item.tipoVehiculo} • {item.matriculaVehiculo}
        </Text>
        <Text style={styles.repartidorDetalle}>
          📱 {item.telefono}
        </Text>
        <Text style={styles.repartidorDetalle}>
          💵 Efectivo: ${item.efectivoEnMano?.toFixed(2) || '0.00'} / ${item.topeEfectivo?.toFixed(2) || '0.00'}
        </Text>
      </View>

      <Text style={styles.arrowIcon}>›</Text>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#667eea" />
        <Text style={styles.loadingText}>Cargando repartidores...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerIcon}>🚚</Text>
        <Text style={styles.headerTitle}>DeliveryPool</Text>
        <Text style={styles.headerSubtitle}>Selecciona tu perfil</Text>
      </View>

      <View style={styles.content}>
        <FlatList
          data={repartidores}
          renderItem={renderRepartidor}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>😕</Text>
              <Text style={styles.emptyText}>
                No hay repartidores registrados
              </Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={cargarRepartidores}
              >
                <Text style={styles.retryButtonText}>Reintentar</Text>
              </TouchableOpacity>
            </View>
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
  },
  header: {
    backgroundColor: '#667eea',
    paddingTop: 60,
    paddingBottom: 30,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  headerIcon: {
    fontSize: 60,
    marginBottom: 10,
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
  },
  content: {
    flex: 1,
  },
  listContent: {
    padding: 15,
  },
  repartidorCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 15,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#667eea',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
  },
  vehiculoIcon: {
    position: 'absolute',
    bottom: -5,
    right: -5,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#667eea',
  },
  vehiculoIconText: {
    fontSize: 14,
  },
  repartidorInfo: {
    flex: 1,
  },
  repartidorNombre: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  repartidorDetalle: {
    fontSize: 13,
    color: '#666',
    marginBottom: 2,
  },
  arrowIcon: {
    fontSize: 30,
    color: '#ccc',
    marginLeft: 10,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyIcon: {
    fontSize: 80,
    marginBottom: 20,
  },
  emptyText: {
    fontSize: 18,
    color: '#999',
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: '#667eea',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

