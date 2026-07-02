import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Alert } from 'react-native';
import OpacityPressable from '../components/OpacityPressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { shiftApi, ShiftSlotAvailability } from '../services/shift.service';
import { poolApi } from '../services/pool.service';
import { useAuth } from '../contexts/AuthContext';
import { formatAppError } from '../utils/errors';
import { formatLocalDate, formatShiftWeekday, uniqueBookingRequests } from '../utils/shift-format';

type Props = {
  poolId: number;
  requestId: number;
  onDone: () => void;
  onBack: () => void;
};

function formatTime(t: string): string {
  return t?.length >= 5 ? t.slice(0, 5) : t;
}

function slotKey(s: ShiftSlotAvailability): string {
  return String(s.slot_id);
}

export default function CompletarIngresoPoolScreen({ poolId, requestId, onDone, onBack }: Props) {
  const { recargarRepartidor } = useAuth();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [slots, setSlots] = useState<ShiftSlotAvailability[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const from = new Date();
      const to = new Date();
      to.setDate(to.getDate() + 14);
      const list = await shiftApi.availability(
        poolId,
        formatLocalDate(from),
        formatLocalDate(to)
      );
      setSlots(list.filter((slot) => slot.day_of_week != null));
    } catch (e) {
      Alert.alert('Error', formatAppError(e));
    } finally {
      setLoading(false);
    }
  }, [poolId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (s: ShiftSlotAvailability) => {
    const key = slotKey(s);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const confirm = async () => {
    if (selected.size === 0) {
      Alert.alert('Elegí al menos un turno', 'Marcá los bloques en los que vas a trabajar.');
      return;
    }
    setBusy(true);
    try {
      const requests = uniqueBookingRequests(
        slots.filter((s) => selected.has(slotKey(s)))
      );
      await poolApi.completeJoinRequest(poolId, requestId, {
        reservation_requests: requests,
      });
      await recargarRepartidor();
      Alert.alert('¡Listo!', 'Ya formás parte del pool.');
      onDone();
    } catch (e) {
      Alert.alert('Error', formatAppError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <OpacityPressable onPress={onBack}>
          <Text style={styles.link}>← Volver</Text>
        </OpacityPressable>
        <Text style={styles.title}>Completar ingreso</Text>
        <Text style={styles.hint}>
          Tu solicitud fue aprobada. Elegí los turnos en los que vas a trabajar.
        </Text>
        {loading ? (
          <ActivityIndicator size="large" color="#667eea" />
        ) : (
          slots.map((s) => {
            const key = slotKey(s);
            const on = selected.has(key);
            const full = s.spots_remaining <= 0;
            return (
              <OpacityPressable
                key={key}
                style={[styles.slot, on && styles.slotOn, full && styles.slotDisabled]}
                disabled={full}
                onPress={() => toggle(s)}
              >
                <Text style={styles.slotTitle}>
                  {formatShiftWeekday(s.day_of_week, s.service_date)} · {formatTime(s.start_time)}–{formatTime(s.end_time)}
                </Text>
                <Text style={styles.slotMeta}>
                  {s.label ?? 'Turno'} · cupo {s.spots_remaining}
                </Text>
              </OpacityPressable>
            );
          })
        )}
        <OpacityPressable
          style={[styles.btn, busy && styles.btnDisabled]}
          disabled={busy}
          onPress={() => void confirm()}
        >
          <Text style={styles.btnText}>{busy ? 'Guardando…' : 'Confirmar turnos'}</Text>
        </OpacityPressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  scroll: { padding: 16, gap: 10 },
  link: { color: '#667eea', fontWeight: '600' },
  title: { fontSize: 22, fontWeight: '700' },
  hint: { color: '#6b7280', lineHeight: 20 },
  slot: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#fff',
  },
  slotOn: { borderColor: '#667eea', backgroundColor: '#eef2ff' },
  slotDisabled: { opacity: 0.5 },
  slotTitle: { fontWeight: '600', color: '#111827' },
  slotMeta: { fontSize: 12, color: '#6b7280', marginTop: 4 },
  btn: {
    backgroundColor: '#667eea',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: '#fff', fontWeight: '700' },
});
