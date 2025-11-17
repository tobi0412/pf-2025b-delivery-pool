import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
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
    } finally {
      setLoading(false);
    }
  };

  const handleSeleccionarRepartidor = (repartidor: RepartidorResponse) => {
    Alert.alert(
      'Confirmar Selección',
      `¿Estás seguro de seleccionar a ${repartidor.nombre} ${repartidor.apellido}?`,
      [
        {
          text: 'Cancelar',
          style: 'cancel'
        },
        {
          text: 'Confirmar',
          onPress: async () => {
            try {
              await seleccionarRepartidor(repartidor);
              // La navegación se manejará automáticamente en App.tsx
            } catch (error) {
              console.error('Error seleccionando repartidor:', error);
            }
          }
        }
      ]
    );
  };

  const getVehiculoIcon = (tipoVehiculo: string) => {
    const iconProps = { size: 20, color: '#3498db' };
    switch (tipoVehiculo) {
      case 'MOTO':
        return <MaterialCommunityIcons name="motorbike" {...iconProps} />;
      case 'AUTO':
        return <MaterialCommunityIcons name="car" {...iconProps} />;
      case 'BICICLETA':
        return <MaterialCommunityIcons name="bicycle" {...iconProps} />;
      case 'A_PIE':
        return <MaterialCommunityIcons name="walk" {...iconProps} />;
      default:
        return <MaterialCommunityIcons name="truck-delivery" {...iconProps} />;
    }
  };

  const getVehiculoNombre = (tipoVehiculo: string) => {
    switch (tipoVehiculo) {
      case 'MOTO': return 'Moto';
      case 'AUTO': return 'Auto';
      case 'BICICLETA': return 'Bicicleta';
      case 'A_PIE': return 'A pie';
      default: return tipoVehiculo;
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3498db" />
        <Text style={styles.loadingText}>Cargando repartidores...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTitleContainer}>
    
          <Text style={styles.headerTitle}>DeliveryPool</Text>
        </View>
        <Text style={styles.headerSubtitle}>Selección de Repartidor</Text>
      </View>

      {/* Content */}
      <View style={styles.content}>
        <Text style={styles.sectionTitle}>Selecciona tu perfil:</Text>
        
        <ScrollView 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {repartidores.map((repartidor) => (
            <TouchableOpacity
              key={repartidor.id}
              style={styles.repartidorCard}
              onPress={() => handleSeleccionarRepartidor(repartidor)}
              activeOpacity={0.7}
            >
              <View style={styles.cardContent}>
                {/* Avatar con Iniciales */}
                <View style={styles.avatarContainer}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {repartidor.nombre.charAt(0)}{repartidor.apellido.charAt(0)}
                    </Text>
                  </View>
                </View>
                
                <View style={styles.repartidorInfo}>
                  <Text style={styles.repartidorNombre}>
                    {repartidor.nombre} {repartidor.apellido}
                  </Text>
                  
                  <View style={styles.vehiculoRow}>
                    <View style={styles.vehiculoIconContainer}>
                      {getVehiculoIcon(repartidor.tipoVehiculo)}
                    </View>
                    <Text style={styles.vehiculoText}>
                      {getVehiculoNombre(repartidor.tipoVehiculo)}
                    </Text>
                  </View>
                  
                  <View style={styles.efectivoSection}>
                    <View style={styles.efectivoHeader}>
                      <MaterialCommunityIcons name="cash" size={16} color="#10b981" />
                      <Text style={styles.efectivoText}>
                        Efectivo: ${repartidor.efectivoEnMano.toLocaleString()} / ${repartidor.topeEfectivo.toLocaleString()}
                      </Text>
                    </View>
                    <View style={styles.progressBarContainer}>
                      <View 
                        style={[
                          styles.progressBarFill, 
                          { width: `${Math.min((repartidor.efectivoEnMano / repartidor.topeEfectivo) * 100, 100)}%` }
                        ]}
                      />
                    </View>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            Selecciona tu perfil de repartidor para comenzar a recibir pedidos de entrega
          </Text>
        </View>
      </View>
    </SafeAreaView>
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
    marginTop: 16,
    fontSize: 16,
    color: '#2c3e50',
  },
  header: {
    backgroundColor: 'white',
    paddingVertical: 16,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  headerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  headerSubtitle: {
    fontSize: 16,
    textAlign: 'center',
    color: '#7f8c8d',
    marginTop: 4,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2c3e50',
    marginTop: 16,
    marginBottom: 16,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  repartidorCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarContainer: {
    marginRight: 16,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#3498db',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: 'white',
  },
  repartidorInfo: {
    flex: 1,
  },
  repartidorNombre: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 8,
  },
  vehiculoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  vehiculoIconContainer: {
    marginRight: 8,
  },
  vehiculoText: {
    fontSize: 14,
    color: '#7f8c8d',
  },
  efectivoSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  efectivoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  efectivoText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2c3e50',
  },
  progressBarContainer: {
    width: '100%',
    height: 8,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 4,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#2ecc71',
    borderRadius: 4,
  },
  infoBox: {
    marginTop: 16,
    marginBottom: 16,
    padding: 16,
    backgroundColor: '#e3f2fd',
    borderRadius: 12,
  },
  infoText: {
    color: '#2c3e50',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '500',
  },
});

