import React, { useCallback, useEffect, useReducer } from 'react';
import { View, Text, StyleSheet, FlatList, ScrollView, ActivityIndicator, Alert, type ListRenderItem } from 'react-native';
import OpacityPressable from '../components/OpacityPressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { shiftApi, ShiftSlotAvailability } from '../services/shift.service';
import { useAuth } from '../contexts/AuthContext';
import { formatAppError } from '../utils/errors';
import { formatLocalDate, formatShiftWeekday, uniqueBookingRequests } from '../utils/shift-format';
import {
  initialJoinPoolScreenState,
  joinPoolScreenReducer,
} from './join-pool-screen-state';

type Props = {
  poolId: number;
  invitationToken: string;
  onDone: () => void;
  onBack?: () => void;
};

function formatTime(t: string): string {
  return t?.length >= 5 ? t.slice(0, 5) : t;
}

function slotKey(s: ShiftSlotAvailability): string {
  return String(s.slot_id);
}

export default function JoinPoolScreen({ poolId, invitationToken, onDone, onBack }: Props) {
  const { recargarRepartidor } = useAuth();
  const [state, dispatch] = useReducer(joinPoolScreenReducer, initialJoinPoolScreenState);
  const { loading, busy, slots, selected, termsVersion, termsText, termsAccepted } = state;

  const load = useCallback(async () => {
    dispatch({ type: 'load_start' });
    try {
      const terms = await shiftApi.poolTerms(poolId, invitationToken);
      const from = new Date();
      const to = new Date();
      to.setDate(to.getDate() + 14);
      const fromStr = formatLocalDate(from);
      const toStr = formatLocalDate(to);
      const list = await shiftApi.availability(poolId, fromStr, toStr, invitationToken);
      const weeklySlots: ShiftSlotAvailability[] = [];
      for (const slot of list) {
        if (slot.day_of_week != null) weeklySlots.push(slot);
      }
      dispatch({
        type: 'load_success',
        slots: weeklySlots,
        termsVersion: terms.terms_version,
        termsText: terms.terms_text,
      });
    } catch (e) {
      Alert.alert('Error', formatAppError(e));
    } finally {
      dispatch({ type: 'load_end' });
    }
  }, [poolId, invitationToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = useCallback((s: ShiftSlotAvailability) => {
    dispatch({ type: 'toggle_slot', key: slotKey(s) });
  }, []);

  const renderSlot = useCallback<ListRenderItem<ShiftSlotAvailability>>(
    ({ item: s }) => {
      const key = slotKey(s);
      const on = selected.has(key);
      return (
        <OpacityPressable
          style={[styles.card, on && styles.cardOn]}
          onPress={() => toggle(s)}
        >
          <Text style={styles.cardTitle}>
            {s.label?.trim() ? s.label.trim() : 'Turno'}
          </Text>
          <Text style={styles.cardSubtitle}>
            {formatShiftWeekday(s.day_of_week, s.service_date)}{' '}
            {formatTime(s.start_time)}–{formatTime(s.end_time)}
          </Text>
          <Text style={styles.cardMeta}>
            Cupo libre: {s.spots_remaining} de {s.max_motorcycles}
          </Text>
        </OpacityPressable>
      );
    },
    [selected, toggle],
  );

  const confirm = async () => {
    if (selected.size === 0) {
      Alert.alert('Elegí al menos un turno', 'Marcá los bloques en los que vas a trabajar.');
      return;
    }
    if (termsVersion && !termsAccepted) {
      Alert.alert('Reglamento', 'Debés aceptar el reglamento del pool para continuar.');
      return;
    }
    dispatch({ type: 'set_busy', busy: true });
    try {
      const bookingRequests: { slot_id: number }[] = [];
      for (const slot of slots) {
        if (selected.has(slotKey(slot))) {
          bookingRequests.push({ slot_id: slot.slot_id });
        }
      }
      const requests = uniqueBookingRequests(bookingRequests);
      await shiftApi.joinPool(
        invitationToken,
        requests,
        termsVersion
          ? { terms_version: termsVersion, terms_accepted: true }
          : undefined
      );
      await recargarRepartidor();
      Alert.alert('Listo', 'Te uniste al pool con tus turnos reservados.');
      onDone();
    } catch (e) {
      Alert.alert('Error', axiosMessage(e) || formatAppError(e));
    } finally {
      dispatch({ type: 'set_busy', busy: false });
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        {onBack ? (
          <OpacityPressable onPress={onBack}>
            <Text style={styles.back}>← Volver</Text>
          </OpacityPressable>
        ) : null}
        <Text style={styles.title}>Elegí tus turnos</Text>
        <Text style={styles.sub}>
          Seleccioná tus compromisos semanales. Se mantienen activos hasta que los canceles.
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} size="large" color="#667eea" />
      ) : slots.length === 0 ? (
        <Text style={styles.empty}>No hay franjas semanales con cupo disponibles.</Text>
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={slots}
          keyExtractor={(s) => slotKey(s)}
          renderItem={renderSlot}
        />
      )}

      {termsText ? (
        <ScrollView style={styles.termsBox} nestedScrollEnabled>
          <Text style={styles.termsText}>{termsText}</Text>
        </ScrollView>
      ) : null}

      {termsVersion ? (
        <OpacityPressable
          style={styles.termsRow}
          onPress={() => dispatch({ type: 'set_terms_accepted', accepted: !termsAccepted })}
        >
          <Text style={styles.termsCheck}>{termsAccepted ? '☑' : '☐'}</Text>
          <Text style={styles.termsLabel}>
            Acepto el reglamento del pool (v{termsVersion})
          </Text>
        </OpacityPressable>
      ) : null}

      <OpacityPressable
        style={[styles.btn, (busy || selected.size === 0) && styles.btnDisabled]}
        disabled={busy || selected.size === 0}
        onPress={() => void confirm()}
      >
        <Text style={styles.btnText}>{busy ? 'Confirmando…' : 'Confirmar ingreso al pool'}</Text>
      </OpacityPressable>
    </SafeAreaView>
  );
}

function axiosMessage(e: unknown): string | null {
  if (typeof e === 'object' && e !== null && 'response' in e) {
    const data = (e as { response?: { data?: { message?: string } } }).response?.data;
    if (data?.message) return data.message;
  }
  return null;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f5f5' },
  header: { padding: 16, paddingBottom: 8 },
  back: { color: '#667eea', marginBottom: 8, fontSize: 15 },
  title: { fontSize: 22, fontWeight: '700', color: '#222' },
  sub: { fontSize: 14, color: '#666', marginTop: 6 },
  loader: { marginTop: 40 },
  empty: { textAlign: 'center', color: '#888', marginTop: 32, paddingHorizontal: 24 },
  list: { padding: 16, paddingBottom: 100 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cardOn: { borderColor: '#667eea', backgroundColor: '#f0f3ff' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#222' },
  cardSubtitle: { fontSize: 14, color: '#444', marginTop: 4 },
  cardMeta: { fontSize: 13, color: '#666', marginTop: 4 },
  termsBox: {
    maxHeight: 120,
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 10,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  termsText: { fontSize: 12, color: '#444', lineHeight: 18 },
  termsRow: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, marginBottom: 8, gap: 8 },
  termsCheck: { fontSize: 18, color: '#667eea' },
  termsLabel: { flex: 1, fontSize: 13, color: '#333' },
  btn: {
    margin: 16,
    backgroundColor: '#667eea',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
