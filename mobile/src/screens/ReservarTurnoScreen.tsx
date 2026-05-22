import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { shiftApi, ShiftSlotAvailability } from '../services/shift.service';
import { useAuth } from '../contexts/AuthContext';
import ShiftSlotList from '../components/ShiftSlotList';
import { defaultAvailabilityRange, shiftSlotKey, uniqueBookingRequests } from '../utils/shift-format';
import { riderUi } from '../theme/rider-ui';

type Props = {
  onBack: () => void;
  onDone: () => void;
};

function axiosMessage(e: unknown): string | null {
  if (typeof e === 'object' && e !== null && 'response' in e) {
    const data = (e as { response?: { data?: { message?: string } } }).response?.data;
    if (data?.message) return data.message;
  }
  return null;
}

export default function ReservarTurnoScreen({ onBack, onDone }: Props) {
  const { repartidor } = useAuth();
  const poolId = repartidor?.pool_id;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [slots, setSlots] = useState<ShiftSlotAvailability[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!poolId) {
      setLoading(false);
      return;
    }
    const { from, to } = defaultAvailabilityRange();
    void shiftApi
      .availability(poolId, from, to)
      .then(setSlots)
      .catch((e) => {
        Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo cargar la grilla');
      })
      .finally(() => setLoading(false));
  }, [poolId]);

  const toggle = useCallback((s: ShiftSlotAvailability) => {
    const key = shiftSlotKey(s);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const confirm = async () => {
    if (!poolId) return;
    if (selected.size === 0) {
      Alert.alert('Elegí al menos un turno', 'Marcá los bloques que querés reservar.');
      return;
    }
    setBusy(true);
    try {
      const requests = uniqueBookingRequests(
        slots
          .filter((s) => selected.has(shiftSlotKey(s)))
          .map((s) => ({ slot_id: s.slot_id, service_date: s.service_date }))
      );
      await shiftApi.createBookings(poolId, requests);
      Alert.alert('Listo', 'Turnos reservados correctamente.');
      onDone();
    } catch (e) {
      Alert.alert('Error', axiosMessage(e) ?? (e instanceof Error ? e.message : 'No se pudo reservar'));
    } finally {
      setBusy(false);
    }
  };

  if (!poolId) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack}>
            <MaterialCommunityIcons name="arrow-left" size={20} color={riderUi.accent} />
            <Text style={styles.back}>Volver</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Reservar turno</Text>
        </View>
        <Text style={styles.empty}>Unite a un pool para reservar turnos.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <MaterialCommunityIcons name="arrow-left" size={20} color={riderUi.accent} />
          <Text style={styles.back}>Volver</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Reservar turno</Text>
        <Text style={styles.sub}>
          Elegí bloques en las próximas 2 semanas. Usá las pestañas por día para filtrar.
        </Text>
        {selected.size > 0 ? (
          <View style={styles.selectionPill}>
            <MaterialCommunityIcons name="checkbox-marked-circle-outline" size={16} color={riderUi.accent} />
            <Text style={styles.selectionText}>
              {selected.size} {selected.size === 1 ? 'turno seleccionado' : 'turnos seleccionados'}
            </Text>
          </View>
        ) : null}
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} size="large" color={riderUi.accent} />
      ) : (
        <ShiftSlotList slots={slots} selected={selected} onToggle={toggle} />
      )}

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.btn, (busy || selected.size === 0) && styles.btnDisabled]}
          disabled={busy || selected.size === 0}
          onPress={() => void confirm()}
        >
          <Text style={styles.btnText}>
            {busy ? 'Reservando…' : `Confirmar reserva${selected.size > 0 ? ` (${selected.size})` : ''}`}
          </Text>
        </TouchableOpacity>
      </View>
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
  sub: { fontSize: 14, color: riderUi.inkMuted, marginTop: 6, lineHeight: 20 },
  selectionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: riderUi.accentSoft,
  },
  selectionText: { fontSize: 13, fontWeight: '600', color: riderUi.accent },
  loader: { marginTop: 40 },
  empty: { textAlign: 'center', color: riderUi.inkMuted, marginTop: 32, paddingHorizontal: 24 },
  footer: {
    padding: 16,
    paddingTop: 8,
    backgroundColor: riderUi.surface,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  btn: {
    backgroundColor: riderUi.accent,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.45 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
