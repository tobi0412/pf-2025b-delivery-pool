import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { shiftApi, ShiftSlotAvailability } from '../services/shift.service';
import { useAuth } from '../contexts/AuthContext';
import { formatAppError } from '../utils/errors';
import { formatLocalDate, shiftSlotKey, uniqueBookingRequests } from '../utils/shift-format';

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
  return `${s.slot_id}-${s.service_date}`;
}

export default function JoinPoolScreen({ poolId, invitationToken, onDone, onBack }: Props) {
  const { recargarRepartidor } = useAuth();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [slots, setSlots] = useState<ShiftSlotAvailability[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [termsVersion, setTermsVersion] = useState<string | null>(null);
  const [termsText, setTermsText] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const terms = await shiftApi.poolTerms(poolId, invitationToken);
      setTermsVersion(terms.terms_version);
      setTermsText(terms.terms_text);
      const from = new Date();
      const to = new Date();
      to.setDate(to.getDate() + 14);
      const fromStr = formatLocalDate(from);
      const toStr = formatLocalDate(to);
      const list = await shiftApi.availability(poolId, fromStr, toStr, invitationToken);
      setSlots(list);
    } catch (e) {
      Alert.alert('Error', formatAppError(e));
    } finally {
      setLoading(false);
    }
  }, [poolId, invitationToken]);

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
    if (termsVersion && !termsAccepted) {
      Alert.alert('Reglamento', 'Debés aceptar el reglamento del pool para continuar.');
      return;
    }
    setBusy(true);
    try {
      const requests = uniqueBookingRequests(
        slots
          .filter((s) => selected.has(slotKey(s)))
          .map((s) => ({ slot_id: s.slot_id, service_date: s.service_date }))
      );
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
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        {onBack ? (
          <TouchableOpacity onPress={onBack}>
            <Text style={styles.back}>← Volver</Text>
          </TouchableOpacity>
        ) : null}
        <Text style={styles.title}>Elegí tus turnos</Text>
        <Text style={styles.sub}>
          Seleccioná los bloques en los que vas a trabajar en la cooperativa (próximas 2 semanas).
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} size="large" color="#667eea" />
      ) : slots.length === 0 ? (
        <Text style={styles.empty}>No hay franjas con cupo en este período.</Text>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {slots.map((s) => {
            const key = slotKey(s);
            const on = selected.has(key);
            return (
              <TouchableOpacity
                key={key}
                style={[styles.card, on && styles.cardOn]}
                onPress={() => toggle(s)}
              >
                <Text style={styles.cardTitle}>
                  {s.label?.trim() ? s.label.trim() : 'Turno'}
                </Text>
                <Text style={styles.cardSubtitle}>
                  {new Date(s.service_date + 'T12:00:00').toLocaleDateString('es-AR', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}{' '}
                  {formatTime(s.start_time)}–{formatTime(s.end_time)}
                </Text>
                <Text style={styles.cardMeta}>
                  Cupo libre: {s.spots_remaining} de {s.max_motorcycles}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {termsText ? (
        <ScrollView style={styles.termsBox} nestedScrollEnabled>
          <Text style={styles.termsText}>{termsText}</Text>
        </ScrollView>
      ) : null}

      {termsVersion ? (
        <TouchableOpacity
          style={styles.termsRow}
          onPress={() => setTermsAccepted((v) => !v)}
        >
          <Text style={styles.termsCheck}>{termsAccepted ? '☑' : '☐'}</Text>
          <Text style={styles.termsLabel}>
            Acepto el reglamento del pool (v{termsVersion})
          </Text>
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity
        style={[styles.btn, (busy || selected.size === 0) && styles.btnDisabled]}
        disabled={busy || selected.size === 0}
        onPress={() => void confirm()}
      >
        <Text style={styles.btnText}>{busy ? 'Confirmando…' : 'Confirmar ingreso al pool'}</Text>
      </TouchableOpacity>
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
