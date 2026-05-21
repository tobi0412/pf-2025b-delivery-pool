import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { shiftApi, RiderShiftBooking } from '../services/shift.service';
import { getCachedQuery } from '../services/query-cache';
import { poolApi } from '../services/pool.service';
import { locationService } from '../services/location.service';
import { isWithinPoolRadius } from '../utils/geofence';
import { formatShiftTime } from '../utils/shift-format';
import { useAuth } from '../contexts/AuthContext';
import { useDeliverySync } from '../contexts/DeliverySyncContext';

type Props = {
  onBack: () => void;
};

function statusLabel(item: RiderShiftBooking): string {
  if (item.status === 'NO_SHOW') return 'No-show';
  if (item.status === 'CANCELLED') return 'Cancelado';
  if (item.status === 'COMPLETED') return 'Completado';
  if (item.late_cancel) return 'Cancelación tardía';
  if (item.checked_in_at && !item.checked_out_at) return 'En curso';
  return 'Reservado';
}

export default function MisTurnosScreen({ onBack }: Props) {
  const router = useRouter();
  const { repartidor, recargarRepartidor } = useAuth();
  const [bookings, setBookings] = useState<RiderShiftBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (opts?: { force?: boolean }) => {
    const cached = getCachedQuery<RiderShiftBooking[]>('shift-bookings');
    if (cached && !opts?.force) {
      setBookings(cached);
      setLoading(false);
    } else if (!opts?.force && !cached) {
      setLoading(true);
    }
    try {
      const list = await shiftApi.myBookings({ force: opts?.force });
      setBookings(list);
    } catch (e) {
      if (!cached) {
        Alert.alert('Error', e instanceof Error ? e.message : 'No se pudieron cargar los turnos');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useDeliverySync({
    onShiftBookingsChange: () => {
      shiftApi.invalidateBookingsCache();
      void load({ force: true });
    },
  });

  const cancel = (b: RiderShiftBooking) => {
    Alert.alert(
      'Cancelar turno',
      `¿Cancelar el turno del ${new Date(b.service_date + 'T12:00:00').toLocaleDateString('es-AR')}?`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Sí, cancelar',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await shiftApi.cancelBooking(b.id);
                await load();
              } catch (e) {
                Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo cancelar');
              }
            })();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.back}>← Volver</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Gestionar turnos</Text>
        <TouchableOpacity
          style={styles.reserveBtn}
          onPress={() => router.push('/reservar-turno')}
        >
          <Text style={styles.reserveText}>+ Reservar turno</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} size="large" color="#667eea" />
      ) : (
        <FlatList
          data={bookings}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load({ force: true });
              }}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>No tenés turnos reservados próximos.</Text>
          }
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {new Date(item.service_date + 'T12:00:00').toLocaleDateString('es-AR', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </Text>
              <Text style={styles.cardSub}>
                {formatShiftTime(item.start_time)} – {formatShiftTime(item.end_time)}
                {item.slot_label ? ` · ${item.slot_label}` : ''}
              </Text>
              <Text style={styles.statusBadge}>{statusLabel(item)}</Text>
              {!item.checked_in_at && item.status === 'BOOKED' && (
                <TouchableOpacity
                  style={styles.checkInBtn}
                  onPress={() => {
                    void (async () => {
                      try {
                        const poolId = repartidor?.pool_id;
                        if (poolId) {
                          const [pool, loc] = await Promise.all([
                            poolApi.get(poolId),
                            locationService.getCurrentLocation(),
                          ]);
                          if (
                            loc &&
                            pool.center_latitude != null &&
                            pool.center_longitude != null &&
                            pool.operation_radius_meters != null &&
                            !isWithinPoolRadius(
                              loc,
                              pool.center_latitude,
                              pool.center_longitude,
                              pool.operation_radius_meters
                            )
                          ) {
                            Alert.alert(
                              'Fuera de zona',
                              'Tenés que estar dentro del área del pool para iniciar el turno.'
                            );
                            return;
                          }
                        }
                        await shiftApi.checkIn(item.id);
                        await recargarRepartidor();
                        await load();
                      } catch (e) {
                        Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo iniciar el turno');
                      }
                    })();
                  }}
                >
                  <Text style={styles.checkInText}>Iniciar turno</Text>
                </TouchableOpacity>
              )}
              {item.checked_in_at && !item.checked_out_at && item.status === 'BOOKED' && (
                <TouchableOpacity
                  style={styles.checkOutBtn}
                  onPress={() => {
                    void (async () => {
                      try {
                        await shiftApi.checkOut(item.id);
                        await recargarRepartidor();
                        await load();
                      } catch (e) {
                        Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo finalizar el turno');
                      }
                    })();
                  }}
                >
                  <Text style={styles.checkOutText}>Finalizar turno</Text>
                </TouchableOpacity>
              )}
              {item.checked_in_at && (
                <Text style={styles.checkedInLabel}>Turno iniciado</Text>
              )}
              {item.status === 'BOOKED' && !item.checked_in_at && (
                <TouchableOpacity style={styles.cancelBtn} onPress={() => cancel(item)}>
                  <Text style={styles.cancelText}>Cancelar reserva</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f5f5' },
  header: { padding: 16 },
  back: { color: '#667eea', marginBottom: 8, fontSize: 15 },
  title: { fontSize: 22, fontWeight: '700' },
  reserveBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
    backgroundColor: '#667eea',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  reserveText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  loader: { marginTop: 40 },
  list: { padding: 16, flexGrow: 1 },
  empty: { textAlign: 'center', color: '#888', marginTop: 32 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  cardTitle: { fontSize: 16, fontWeight: '600' },
  cardSub: { fontSize: 14, color: '#666', marginTop: 4 },
  checkInBtn: {
    marginTop: 10,
    backgroundColor: '#667eea',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  checkInText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  checkOutBtn: {
    marginTop: 10,
    backgroundColor: '#455a64',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  checkOutText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  checkedInLabel: { marginTop: 6, fontSize: 13, color: '#2e7d32', fontWeight: '500' },
  statusBadge: { marginTop: 6, fontSize: 12, color: '#455a64', fontWeight: '600' },
  cancelBtn: { marginTop: 10, alignSelf: 'flex-start' },
  cancelText: { color: '#c62828', fontSize: 14, fontWeight: '500' },
});
