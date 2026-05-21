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
import { shiftApi, ShiftSlotAvailability } from '../services/shift.service';
import { useAuth } from '../contexts/AuthContext';
import ShiftSlotList from '../components/ShiftSlotList';
import { defaultAvailabilityRange, shiftSlotKey, uniqueBookingRequests } from '../utils/shift-format';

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
          <TouchableOpacity onPress={onBack}>
            <Text style={styles.back}>← Volver</Text>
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
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.back}>← Volver</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Reservar turno</Text>
        <Text style={styles.sub}>
          Elegí uno o más bloques disponibles en las próximas 2 semanas.
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} size="large" color="#667eea" />
      ) : (
        <ShiftSlotList slots={slots} selected={selected} onToggle={toggle} />
      )}

      <TouchableOpacity
        style={[styles.btn, (busy || selected.size === 0) && styles.btnDisabled]}
        disabled={busy || selected.size === 0}
        onPress={() => void confirm()}
      >
        <Text style={styles.btnText}>
          {busy ? 'Reservando…' : `Confirmar (${selected.size})`}
        </Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f5f5' },
  header: { padding: 16, paddingBottom: 8 },
  back: { color: '#667eea', marginBottom: 8, fontSize: 15 },
  title: { fontSize: 22, fontWeight: '700', color: '#222' },
  sub: { fontSize: 14, color: '#666', marginTop: 6 },
  loader: { marginTop: 40 },
  empty: { textAlign: 'center', color: '#888', marginTop: 32, paddingHorizontal: 24 },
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
