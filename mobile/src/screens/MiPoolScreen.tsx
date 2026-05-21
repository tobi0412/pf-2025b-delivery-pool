import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Modal,
  FlatList,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { poolApi, PoolInfo, ComplianceEvent } from '../services/pool.service';
import { repartidorApi } from '../services/repartidor.service';
import { shiftApi, RiderShiftBooking } from '../services/shift.service';
import { riderCashAmount } from '../types/repartidor';
import { formatAppError } from '../utils/errors';
import { joinPoolRoute, parseJoinPoolUrl } from '../utils/join-pool-url';
import { complianceEventLabel } from '../utils/compliance-labels';
import { getCachedQuery } from '../services/query-cache';
import { useRouter } from 'expo-router';

type Props = {
  onBack: () => void;
};

const LEAVE_CONFIRM_WORD = 'CONFIRMAR';

export default function MiPoolScreen({ onBack }: Props) {
  const router = useRouter();
  const { repartidor, recargarRepartidor } = useAuth();
  const [inviteInput, setInviteInput] = useState('');
  const poolId = repartidor?.pool_id;
  const [pool, setPool] = useState<PoolInfo | null>(null);
  const [bookings, setBookings] = useState<RiderShiftBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [termsModal, setTermsModal] = useState(false);
  const [termsText, setTermsText] = useState<string | null>(null);
  const [termsVersion, setTermsVersion] = useState<string | null>(null);
  const [compliance, setCompliance] = useState<ComplianceEvent[]>([]);
  const [leavingPool, setLeavingPool] = useState(false);
  const [leaveConfirmModal, setLeaveConfirmModal] = useState(false);
  const [leaveConfirmText, setLeaveConfirmText] = useState('');

  const leaveConfirmOk =
    leaveConfirmText.trim().toUpperCase() === LEAVE_CONFIRM_WORD;

  const blocked = repartidor?.cash_settlement_blocked === true;
  const cashAmount = riderCashAmount(repartidor);
  const canLeavePool = cashAmount === 0;
  const activeBooking = bookings.find(
    (b) => b.checked_in_at && !b.checked_out_at && b.status === 'BOOKED'
  );

  const load = useCallback(async (opts?: { force?: boolean }) => {
    if (!poolId || !repartidor) {
      setLoading(false);
      return;
    }
    const poolCacheKey = `pool:${poolId}`;
    const cachedPool = getCachedQuery<PoolInfo>(poolCacheKey);
    const cachedShifts = getCachedQuery<RiderShiftBooking[]>('shift-bookings');
    const cachedEvents = getCachedQuery<ComplianceEvent[]>('compliance-events');
    if (!opts?.force) {
      if (cachedPool) setPool(cachedPool);
      if (cachedShifts) setBookings(cachedShifts);
      if (cachedEvents) setCompliance(cachedEvents);
      if (cachedPool || cachedShifts) setLoading(false);
      else setLoading(true);
    } else {
      setLoading(true);
    }
    try {
      const [poolData, shifts, terms, events] = await Promise.all([
        poolApi.get(poolId, { force: opts?.force }),
        shiftApi.myBookings({ force: opts?.force }),
        poolApi.terms(poolId, { force: opts?.force }).catch(() => null),
        poolApi.myComplianceEvents(20, { force: opts?.force }).catch(() => [] as ComplianceEvent[]),
      ]);
      setPool(poolData);
      if (terms) {
        setTermsVersion(terms.terms_version);
      }
      setBookings(shifts);
      setCompliance(events);
    } catch (e) {
      if (!cachedPool && !cachedShifts) {
        Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo cargar el pool');
      }
    } finally {
      setLoading(false);
    }
  }, [poolId, repartidor]);

  useEffect(() => {
    void load();
  }, [load]);

  const openTerms = async () => {
    if (!poolId) return;
    try {
      const t = await poolApi.terms(poolId);
      setTermsVersion(t.terms_version);
      setTermsText(t.terms_text);
      setTermsModal(true);
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo cargar el reglamento');
    }
  };

  const cerrarModalAbandonar = () => {
    setLeaveConfirmModal(false);
    setLeaveConfirmText('');
  };

  const handleAbandonarPool = () => {
    if (!canLeavePool) {
      Alert.alert(
        'Efectivo pendiente',
        `Tenés $${cashAmount.toFixed(2)} en mano. Liquidá todo el efectivo antes de abandonar el pool.`
      );
      return;
    }
    if (activeBooking) {
      Alert.alert(
        'Turno activo',
        'Finalizá el turno en curso antes de abandonar el pool.'
      );
      return;
    }
    setLeaveConfirmText('');
    setLeaveConfirmModal(true);
  };

  const confirmarAbandonarPool = () => {
    if (!leaveConfirmOk || leavingPool) return;
    void (async () => {
      setLeavingPool(true);
      try {
        await repartidorApi.leavePool();
        poolApi.invalidatePoolCache(poolId);
        shiftApi.invalidateBookingsCache();
        cerrarModalAbandonar();
        await recargarRepartidor();
        Alert.alert('Listo', 'Ya no pertenecés a este pool.');
        onBack();
      } catch (e) {
        Alert.alert('No se pudo abandonar', formatAppError(e));
      } finally {
        setLeavingPool(false);
      }
    })();
  };

  const handleUnirsePool = () => {
    const parsed = parseJoinPoolUrl(inviteInput);
    if (!parsed) {
      Alert.alert(
        'Link inválido',
        'Pegá el link completo de invitación (debe incluir poolId y token).'
      );
      return;
    }
    setInviteInput('');
    router.push(joinPoolRoute(parsed));
  };

  if (!poolId) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <TouchableOpacity onPress={onBack}>
            <Text style={styles.link}>← Volver</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Mi pool</Text>
          <View style={styles.poolJoinCard}>
            <Text style={styles.poolJoinTitle}>Unirse a un pool</Text>
            <Text style={styles.poolJoinHint}>
              Pegá el código de invitación o el link que te envió el administrador del pool.
            </Text>
            <TextInput
              style={styles.poolJoinInput}
              value={inviteInput}
              onChangeText={setInviteInput}
              placeholder="Código o link de invitación"
              placeholderTextColor="#9ca3af"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity style={styles.poolJoinBtn} onPress={handleUnirsePool}>
              <Text style={styles.poolJoinBtnText}>Continuar</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.link}>← Volver</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Mi pool</Text>

        {loading ? (
          <ActivityIndicator size="large" color="#667eea" style={styles.loader} />
        ) : (
          <>
            {blocked && (
              <View style={styles.blockedBanner}>
                <Text style={styles.blockedTitle}>Liquidación de efectivo bloqueada</Text>
                <Text style={styles.blockedText}>
                  No vas a recibir nuevos pedidos hasta regularizar con el administrador del pool.
                </Text>
              </View>
            )}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>{pool?.name ?? `Pool #${poolId}`}</Text>
              {pool?.hourly_rate != null && (
                <Text style={styles.cardSub}>Tarifa cooperativa: ${pool.hourly_rate}/h</Text>
              )}
              {pool?.operation_radius_meters != null && (
                <Text style={styles.cardSub}>
                  Zona operativa: {pool.operation_radius_meters} m desde el centro
                </Text>
              )}
              <Text style={styles.cardSub}>
                {activeBooking ? 'En turno activo' : 'Sin check-in en un turno ahora'}
              </Text>
              <TouchableOpacity onPress={() => void openTerms()}>
                <Text style={styles.linkInline}>Ver reglamento ({termsVersion ?? '…'})</Text>
              </TouchableOpacity>
            </View>

            {compliance.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Avisos</Text>
                <FlatList
                  data={compliance}
                  keyExtractor={(item) => String(item.id)}
                  scrollEnabled={false}
                  renderItem={({ item }) => (
                    <View style={styles.eventRow}>
                      <Text style={styles.eventCode}>{complianceEventLabel(item.code)}</Text>
                      <Text style={styles.eventDate}>
                        {new Date(item.occurred_at).toLocaleString('es-AR')}
                      </Text>
                    </View>
                  )}
                />
              </View>
            )}

            <TouchableOpacity
              style={[styles.leaveBtn, (!canLeavePool || leavingPool) && styles.leaveBtnDisabled]}
              onPress={handleAbandonarPool}
              disabled={leavingPool}
            >
              <Text style={styles.leaveBtnText}>
                {leavingPool ? 'Abandonando…' : 'Abandonar pool'}
              </Text>
            </TouchableOpacity>
            {!canLeavePool && (
              <Text style={styles.leaveHint}>
                Para abandonar el pool necesitás $0 de efectivo en mano (ahora tenés $
                {cashAmount.toFixed(2)}).
              </Text>
            )}
          </>
        )}
      </ScrollView>

      <Modal
        visible={leaveConfirmModal}
        animationType="slide"
        onRequestClose={cerrarModalAbandonar}
      >
        <SafeAreaView style={styles.modalSafe}>
          <Text style={styles.leaveModalTitle}>Abandonar pool</Text>
          <Text style={styles.leaveModalWarning}>
            Vas a salir de {pool?.name ?? 'este pool'}. Esta acción no se puede deshacer.
          </Text>
          <Text style={styles.leaveModalBullet}>· Se cancelarán todos tus turnos reservados</Text>
          <Text style={styles.leaveModalBullet}>· Dejarás de recibir pedidos de este pool</Text>
          <Text style={styles.leaveModalBullet}>
            · Para volver necesitás una nueva invitación
          </Text>
          <Text style={styles.leaveModalPrompt}>
            Escribí <Text style={styles.leaveModalKeyword}>{LEAVE_CONFIRM_WORD}</Text> para
            continuar:
          </Text>
          <TextInput
            style={styles.leaveConfirmInput}
            value={leaveConfirmText}
            onChangeText={setLeaveConfirmText}
            placeholder={LEAVE_CONFIRM_WORD}
            placeholderTextColor="#9ca3af"
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!leavingPool}
          />
          <TouchableOpacity
            style={[
              styles.leaveConfirmBtn,
              (!leaveConfirmOk || leavingPool) && styles.leaveConfirmBtnDisabled,
            ]}
            onPress={confirmarAbandonarPool}
            disabled={!leaveConfirmOk || leavingPool}
          >
            <Text
              style={[
                styles.leaveConfirmBtnText,
                (!leaveConfirmOk || leavingPool) && styles.leaveConfirmBtnTextDisabled,
              ]}
            >
              {leavingPool ? 'Abandonando…' : 'Abandonar pool definitivamente'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.btnGhost}
            onPress={cerrarModalAbandonar}
            disabled={leavingPool}
          >
            <Text style={styles.btnGhostText}>Cancelar</Text>
          </TouchableOpacity>
        </SafeAreaView>
      </Modal>

      <Modal visible={termsModal} animationType="slide" onRequestClose={() => setTermsModal(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <Text style={styles.modalTitle}>Reglamento {termsVersion ? `(v${termsVersion})` : ''}</Text>
          <ScrollView style={styles.modalScroll}>
            <Text style={styles.termsBody}>
              {termsText?.trim() || 'Sin texto de reglamento cargado para este pool.'}
            </Text>
          </ScrollView>
          <TouchableOpacity style={styles.btn} onPress={() => setTermsModal(false)}>
            <Text style={styles.btnText}>Cerrar</Text>
          </TouchableOpacity>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f5f5' },
  scroll: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '700', marginTop: 8 },
  hint: { fontSize: 14, color: '#555' },
  link: { color: '#667eea', fontSize: 15, marginBottom: 4 },
  linkInline: { color: '#667eea', marginTop: 8, fontSize: 14 },
  loader: { marginTop: 24 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginTop: 4,
  },
  cardTitle: { fontSize: 18, fontWeight: '600' },
  cardSub: { fontSize: 14, color: '#666', marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '600', marginBottom: 6 },
  blockedBanner: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  blockedTitle: { fontWeight: '700', color: '#b91c1c', fontSize: 15 },
  blockedText: { color: '#991b1b', fontSize: 13, marginTop: 4 },
  leaveBtn: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#c62828',
    alignItems: 'center',
  },
  leaveBtnDisabled: {
    borderColor: '#ccc',
    opacity: 0.7,
  },
  leaveBtnText: { color: '#c62828', fontWeight: '600', fontSize: 15 },
  leaveHint: { fontSize: 12, color: '#888', marginTop: 6, textAlign: 'center' },
  eventRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eee' },
  eventCode: { fontWeight: '600', fontSize: 14 },
  eventDate: { fontSize: 12, color: '#888' },
  modalSafe: { flex: 1, padding: 16, backgroundColor: '#fff' },
  modalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 12 },
  modalScroll: { flex: 1, marginBottom: 12 },
  termsBody: { fontSize: 15, lineHeight: 22, color: '#333' },
  btn: {
    backgroundColor: '#667eea',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnText: { color: '#fff', fontWeight: '600' },
  btnGhost: { padding: 12, alignItems: 'center', marginTop: 8 },
  btnGhostText: { color: '#667eea', fontWeight: '600', fontSize: 15 },
  leaveModalTitle: { fontSize: 22, fontWeight: '700', color: '#b91c1c', marginBottom: 12 },
  leaveModalWarning: { fontSize: 16, fontWeight: '600', color: '#1f2937', lineHeight: 22 },
  leaveModalBullet: { fontSize: 14, color: '#4b5563', marginTop: 8, lineHeight: 20 },
  leaveModalPrompt: { fontSize: 14, color: '#374151', marginTop: 20, marginBottom: 8 },
  leaveModalKeyword: { fontWeight: '700', fontFamily: 'monospace', color: '#b91c1c' },
  leaveConfirmInput: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 1,
    backgroundColor: '#f9fafb',
  },
  leaveConfirmBtn: {
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 8,
    backgroundColor: '#c62828',
    alignItems: 'center',
  },
  leaveConfirmBtnDisabled: {
    backgroundColor: '#e5e7eb',
  },
  leaveConfirmBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  leaveConfirmBtnTextDisabled: { color: '#9ca3af' },
  poolJoinCard: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#fffbeb',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  poolJoinTitle: { fontSize: 15, fontWeight: '700', color: '#92400e' },
  poolJoinHint: { fontSize: 13, color: '#b45309', marginTop: 4, lineHeight: 18 },
  poolJoinInput: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    backgroundColor: '#fff',
    color: '#1f2937',
  },
  poolJoinBtn: {
    marginTop: 8,
    backgroundColor: '#667eea',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  poolJoinBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
});
