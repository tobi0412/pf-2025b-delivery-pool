import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, Alert, RefreshControl, type ListRenderItem } from 'react-native';
import OpacityPressable from '../components/OpacityPressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { shiftApi, ShiftReservation } from '../services/shift.service';
import { getCachedQuery } from '../services/query-cache';
import { poolApi } from '../services/pool.service';
import { locationService } from '../services/location.service';
import { isWithinPoolRadius } from '../utils/geofence';
import {
  formatShiftTime,
  formatShiftWeekday,
  getShiftCheckInAvailability,
} from '../utils/shift-format';
import { checkoutShiftReservation } from '../utils/shift-checkout';
import { useAuth } from '../contexts/AuthContext';
import { useDeliverySync } from '../contexts/DeliverySyncContext';
import ShiftDayTabs from '../components/ShiftDayTabs';
import { buildDayTabsFromWeekdays } from '../utils/shift-day-tabs';
import { riderUi } from '../theme/rider-ui';

type Props = {
  onBack: () => void;
};

function statusLabel(item: ShiftReservation): { text: string; tone: 'reserved' | 'active' | 'done' } {
  if (item.checked_in && !item.checked_out_at) return { text: 'En curso', tone: 'active' };
  if (item.checked_out_at) return { text: 'Finalizado', tone: 'done' };
  return { text: 'Reservado', tone: 'reserved' };
}

export default function MisTurnosScreen({ onBack }: Props) {
  const router = useRouter();
  const { repartidor, recargarRepartidor } = useAuth();
  const [bookings, setBookings] = useState<ShiftReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dayKey, setDayKey] = useState('__all__');

  const load = useCallback(async (opts?: { force?: boolean }) => {
    const cached = getCachedQuery<ShiftReservation[]>('shift-reservations');
    if (cached && !opts?.force) {
      setBookings(cached);
      setLoading(false);
    } else if (!opts?.force && !cached) {
      setLoading(true);
    }
    try {
      const list = await shiftApi.myReservations({ force: opts?.force });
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

  useFocusEffect(
    useCallback(() => {
      void load({ force: true });
    }, [load])
  );

  useDeliverySync({
    onShiftBookingsChange: () => {
      shiftApi.invalidateReservationsCache();
      void load({ force: true });
    },
  });

  const dayTabs = useMemo(
    () => buildDayTabsFromWeekdays(bookings.map((b) => b.day_of_week)),
    [bookings]
  );

  const filteredBookings = useMemo(() => {
    if (dayKey === '__all__' || dayTabs.length <= 1) return bookings;
    return bookings.filter((b) => b.day_of_week === dayKey);
  }, [bookings, dayKey, dayTabs.length]);

  const cancel = useCallback((b: ShiftReservation) => {
    Alert.alert(
      'Cancelar turno',
      `¿Cancelar tu suscripción de los ${formatShiftWeekday(b.day_of_week, b.service_date)} de ${formatShiftTime(b.start_time)} a ${formatShiftTime(b.end_time)}? Perdés también las semanas futuras.`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Sí, cancelar',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await shiftApi.cancelReservation(b.id);
                await load();
              } catch (e) {
                Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo cancelar');
              }
            })();
          },
        },
      ]
    );
  }, [load]);

  const refreshControl = useMemo(
    () => (
      <RefreshControl
        refreshing={refreshing}
        tintColor={riderUi.accent}
        onRefresh={() => {
          setRefreshing(true);
          void load({ force: true });
        }}
      />
    ),
    [refreshing, load],
  );

  const renderCard = useCallback<ListRenderItem<ShiftReservation>>(
    ({ item }) => {
    const status = statusLabel(item);
    const checkInAvailability = getShiftCheckInAvailability(item);
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.timeBlock}>
            <Text style={styles.timeStart}>{formatShiftTime(item.start_time)}</Text>
            <Text style={styles.timeSep}>–</Text>
            <Text style={styles.timeEnd}>{formatShiftTime(item.end_time)}</Text>
          </View>
          <View
            style={[
              styles.badge,
              status.tone === 'active' && styles.badgeActive,
              status.tone === 'done' && styles.badgeDone,
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                status.tone === 'active' && styles.badgeTextActive,
                status.tone === 'done' && styles.badgeTextDone,
              ]}
            >
              {status.text}
            </Text>
          </View>
        </View>

        <Text style={styles.cardDate}>
          Todos los {formatShiftWeekday(item.day_of_week, item.service_date)}
        </Text>
        <Text style={styles.slotLabel}>
          Próxima ocurrencia: {new Date(item.service_date + 'T12:00:00').toLocaleDateString('es-AR')}
        </Text>
        {item.slot_label ? <Text style={styles.slotLabel}>{item.slot_label}</Text> : null}
        {checkInAvailability.statusHint ? (
          <Text style={styles.checkInHint}>{checkInAvailability.statusHint}</Text>
        ) : null}

        {checkInAvailability.canCheckIn && (
          <OpacityPressable
            style={styles.checkInBtn}
            onPress={() => {
              void (async () => {
                try {
                  const poolId = repartidor?.pool_id;
                  const loc = await locationService.getCurrentLocation();
                  if (!loc) {
                    Alert.alert('Ubicación requerida', 'Necesitamos tu ubicación actual para iniciar el turno.');
                    return;
                  }
                  if (poolId) {
                    const pool = await poolApi.get(poolId);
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
                  await shiftApi.checkIn(item.id, loc);
                  await Promise.all([recargarRepartidor(), load()]);
                } catch (e) {
                  Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo iniciar el turno');
                }
              })();
            }}
          >
            <MaterialCommunityIcons name="play-circle-outline" size={18} color="#fff" />
            <Text style={styles.checkInText}>Iniciar turno</Text>
          </OpacityPressable>
        )}
        {item.checked_in_at && !item.checked_out_at && (
          <OpacityPressable
            style={styles.checkOutBtn}
            onPress={() => {
              void (async () => {
                try {
                  const result = await checkoutShiftReservation(item.id);
                  if (result.ok) {
                    setBookings(result.bookings);
                    await recargarRepartidor();
                    Alert.alert('Turno finalizado', 'Cerraste tu franja correctamente.');
                    return;
                  }
                  if (result.reason === 'already_closed') {
                    setBookings(result.bookings);
                    Alert.alert('Turno ya cerrado', result.message);
                    return;
                  }
                  Alert.alert('No se pudo finalizar el turno', result.message);
                } catch (e) {
                  Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo finalizar el turno');
                }
              })();
            }}
          >
            <MaterialCommunityIcons name="stop-circle-outline" size={18} color="#fff" />
            <Text style={styles.checkOutText}>Finalizar turno</Text>
          </OpacityPressable>
        )}
        {!item.checked_in_at && (
          <OpacityPressable style={styles.cancelBtn} onPress={() => cancel(item)}>
            <Text style={styles.cancelText}>Cancelar suscripción</Text>
          </OpacityPressable>
        )}
      </View>
    );
  },
  [cancel, repartidor?.pool_id, recargarRepartidor, load],
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <OpacityPressable style={styles.backBtn} onPress={onBack}>
          <MaterialCommunityIcons name="arrow-left" size={20} color={riderUi.accent} />
          <Text style={styles.back}>Volver</Text>
        </OpacityPressable>
        <Text style={styles.title}>Gestionar turnos</Text>
        <Text style={styles.sub}>Administrá tus compromisos semanales e iniciá el turno cuando corresponda.</Text>
        <OpacityPressable
          style={styles.reserveBtn}
          onPress={() => router.push('/reservar-turno')}
        >
          <MaterialCommunityIcons name="plus" size={18} color="#fff" />
          <Text style={styles.reserveText}>Reservar turno</Text>
        </OpacityPressable>
      </View>

      {!loading && dayTabs.length > 1 ? (
        <ShiftDayTabs tabs={dayTabs} selectedKey={dayKey} onSelect={setDayKey} />
      ) : null}

      {loading ? (
        <ActivityIndicator style={styles.loader} size="large" color={riderUi.accent} />
      ) : (
        <FlatList
          data={filteredBookings}
          keyExtractor={(item) => String(item.id)}
          refreshControl={refreshControl}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="calendar-blank-outline" size={40} color={riderUi.inkSoft} />
              <Text style={styles.empty}>
                {dayKey !== '__all__' && dayTabs.length > 1
                  ? 'No hay turnos este día.'
                  : 'No tenés suscripciones semanales activas.'}
              </Text>
            </View>
          }
          contentContainerStyle={styles.list}
          renderItem={renderCard}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: riderUi.bg },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    backgroundColor: riderUi.surface,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  back: { color: riderUi.accent, fontSize: 15, fontWeight: '600' },
  title: { fontSize: 24, fontWeight: '800', color: riderUi.ink },
  sub: { fontSize: 14, color: riderUi.inkMuted, marginTop: 4, lineHeight: 20 },
  reserveBtn: {
    marginTop: 14,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: riderUi.accent,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  reserveText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  loader: { marginTop: 40 },
  list: { padding: 16, flexGrow: 1, gap: 12 },
  emptyWrap: { alignItems: 'center', marginTop: 48, gap: 12, paddingHorizontal: 24 },
  empty: { textAlign: 'center', color: riderUi.inkMuted, fontSize: 15 },
  card: {
    backgroundColor: riderUi.surface,
    borderRadius: 16,
    padding: 16,
    ...riderUi.shadow,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  timeBlock: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  timeStart: { fontSize: 22, fontWeight: '800', color: riderUi.ink },
  timeSep: { fontSize: 16, color: riderUi.inkSoft },
  timeEnd: { fontSize: 18, fontWeight: '600', color: riderUi.inkMuted },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
  },
  badgeActive: { backgroundColor: '#d1fae5' },
  badgeDone: { backgroundColor: '#e2e8f0' },
  badgeText: { fontSize: 12, fontWeight: '700', color: riderUi.inkMuted },
  badgeTextActive: { color: riderUi.success },
  badgeTextDone: { color: riderUi.inkSoft },
  cardDate: {
    fontSize: 14,
    color: riderUi.inkMuted,
    marginTop: 8,
    textTransform: 'capitalize',
    fontWeight: '500',
  },
  slotLabel: { fontSize: 13, color: riderUi.accent, marginTop: 4, fontWeight: '600' },
  checkInHint: {
    fontSize: 13,
    color: riderUi.inkMuted,
    marginTop: 10,
    lineHeight: 18,
    fontWeight: '500',
  },
  checkInBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: riderUi.accent,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  checkInText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  checkOutBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#334155',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  checkOutText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  cancelBtn: { marginTop: 12, alignSelf: 'flex-start' },
  cancelText: { color: riderUi.danger, fontSize: 14, fontWeight: '600' },
});
