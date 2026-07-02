import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { shiftApi, ShiftReservation } from '../services/shift.service';
import { poolApi } from '../services/pool.service';
import { locationService } from '../services/location.service';
import { isWithinPoolRadius } from '../utils/geofence';
import { getCachedQuery } from '../services/query-cache';
import { resolveShiftTurnoCard } from '../utils/shift-turno-utils';
import { checkoutShiftReservation } from '../utils/shift-checkout';
import { useDeliverySync } from '../contexts/DeliverySyncContext';
import { riderUi } from '../theme/rider-ui';

type Props = {
  poolId: number | null | undefined;
  onShiftChanged?: () => void;
};

export default function RiderShiftTurnoCard({ poolId, onShiftChanged }: Props) {
  const router = useRouter();
  const [bookings, setBookings] = useState<ShiftReservation[]>([]);
  const [loading, setLoading] = useState(!!poolId);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (opts?: { force?: boolean }) => {
    if (!poolId) {
      setBookings([]);
      setLoading(false);
      return;
    }
    const cached = getCachedQuery<ShiftReservation[]>('shift-reservations');
    if (cached && !opts?.force) {
      setBookings(cached);
      setLoading(false);
    }
    try {
      const list = await shiftApi.myReservations({ force: opts?.force });
      setBookings(list);
    } catch {
      if (!cached) setBookings([]);
    } finally {
      setLoading(false);
    }
  }, [poolId]);

  useEffect(() => {
    void load();
  }, [load]);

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

  if (!poolId) return null;

  const model = resolveShiftTurnoCard(bookings);
  const { booking, action, title, subtitle, slotLabel, inWindow, windowHint } = model;

  const confirmCheckIn = () => {
    if (!booking) return;
    Alert.alert(
      'Iniciar turno',
      `¿Confirmás check-in para la franja ${slotLabel}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Iniciar turno',
          onPress: () => void doCheckIn(booking),
        },
      ],
    );
  };

  const confirmCheckOut = () => {
    if (!booking) return;
    Alert.alert(
      'Finalizar turno',
      `¿Confirmás que querés finalizar el turno ${slotLabel}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Finalizar turno',
          style: 'destructive',
          onPress: () => void doCheckOut(booking),
        },
      ],
    );
  };

  const doCheckIn = async (b: ShiftReservation) => {
    setBusy(true);
    try {
      const [pool, loc] = await Promise.all([
        poolApi.get(poolId),
        locationService.getCurrentLocation(),
      ]);
      if (!loc) {
        Alert.alert('Ubicación requerida', 'Necesitamos tu ubicación actual para iniciar el turno.');
        return;
      }
      if (
        loc &&
        pool.center_latitude != null &&
        pool.center_longitude != null &&
        pool.operation_radius_meters != null &&
        !isWithinPoolRadius(
          loc,
          pool.center_latitude,
          pool.center_longitude,
          pool.operation_radius_meters,
        )
      ) {
        Alert.alert(
          'Fuera de zona',
          'Tenés que estar dentro del área del pool para iniciar el turno.',
        );
        return;
      }
      await shiftApi.checkIn(b.id, loc);
      await load({ force: true });
      onShiftChanged?.();
      Alert.alert('Turno iniciado', 'Ya podés recibir asignaciones del pool.');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo iniciar el turno');
    } finally {
      setBusy(false);
    }
  };

  const doCheckOut = async (b: ShiftReservation) => {
    setBusy(true);
    try {
      const result = await checkoutShiftReservation(b.id);
      if (result.ok) {
        setBookings(result.bookings);
        onShiftChanged?.();
        Alert.alert('Turno finalizado', 'Cerraste tu franja correctamente.');
        return;
      }
      if (result.reason === 'already_closed') {
        setBookings(result.bookings);
        onShiftChanged?.();
        Alert.alert('Turno ya cerrado', result.message);
        return;
      }
      if (result.reason === 'blocked') {
        onShiftChanged?.();
      }
      Alert.alert('No se pudo finalizar el turno', result.message);
    } finally {
      setBusy(false);
    }
  };

  const accentBg = action === 'check_out' ? '#ecfdf5' : riderUi.accentSoft;
  const accentBorder = action === 'check_out' ? '#a7f3d0' : riderUi.accentBorder;

  return (
    <View style={[styles.card, { borderColor: accentBorder, backgroundColor: accentBg }]}>
      <OpacityPressable
        style={styles.topRow}
        onPress={() => router.push('/mis-turnos')}
        activeOpacity={0.85}
      >
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons
            name={action === 'check_out' ? 'play-circle' : 'calendar-clock'}
            size={24}
            color={action === 'check_out' ? riderUi.success : riderUi.accent}
          />
        </View>
        <View style={styles.textCol}>
          <Text style={styles.title}>{title}</Text>
          {slotLabel ? <Text style={styles.slot}>{slotLabel}</Text> : null}
          <Text style={styles.sub}>{subtitle}</Text>
          {windowHint ? <Text style={styles.windowHint}>{windowHint}</Text> : null}
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={riderUi.inkSoft} />
      </OpacityPressable>

      {loading ? (
        <ActivityIndicator color={riderUi.accent} style={styles.loader} />
      ) : (
        <View style={styles.actionsRow}>
          {action === 'check_in' && booking ? (
            <OpacityPressable
              style={[styles.primaryBtn, busy && styles.btnDisabled]}
              onPress={confirmCheckIn}
              disabled={busy || !inWindow}
            >
              <MaterialCommunityIcons name="play-circle-outline" size={18} color="#fff" />
              <Text style={styles.primaryBtnText}>
                {busy ? 'Iniciando…' : 'Iniciar turno'}
              </Text>
            </OpacityPressable>
          ) : null}
          {action === 'check_out' && booking ? (
            <OpacityPressable
              style={[styles.outBtn, busy && styles.btnDisabled]}
              onPress={confirmCheckOut}
              disabled={busy}
            >
              <MaterialCommunityIcons name="stop-circle-outline" size={18} color="#fff" />
              <Text style={styles.outBtnText}>
                {busy ? 'Finalizando…' : 'Finalizar turno'}
              </Text>
            </OpacityPressable>
          ) : null}
          {action === 'none' ? (
            <OpacityPressable
              style={styles.secondaryBtn}
              onPress={() => router.push('/mis-turnos')}
            >
              <Text style={styles.secondaryBtnText}>Gestionar turnos</Text>
            </OpacityPressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 10,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    ...riderUi.shadow,
  },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: riderUi.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: { flex: 1 },
  title: { fontSize: 16, fontWeight: '800', color: riderUi.ink },
  slot: { fontSize: 14, fontWeight: '700', color: riderUi.accent, marginTop: 4 },
  sub: { fontSize: 13, color: riderUi.inkMuted, marginTop: 4, lineHeight: 18 },
  windowHint: { fontSize: 12, color: '#b45309', marginTop: 6, fontWeight: '600' },
  loader: { marginTop: 12 },
  actionsRow: { marginTop: 12, gap: 8 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: riderUi.accent,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  outBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#334155',
    paddingVertical: 12,
    borderRadius: 12,
  },
  outBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  secondaryBtn: {
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: riderUi.surface,
    borderWidth: 1,
    borderColor: riderUi.accentBorder,
  },
  secondaryBtnText: { color: riderUi.accent, fontWeight: '700', fontSize: 14 },
  btnDisabled: { opacity: 0.55 },
});
