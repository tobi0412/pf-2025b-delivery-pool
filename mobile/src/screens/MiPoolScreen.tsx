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
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { poolApi, PoolInfo, ComplianceEvent } from '../services/pool.service';
import { repartidorApi } from '../services/repartidor.service';
import { shiftApi, ShiftReservation } from '../services/shift.service';
import { riderCashAmount } from '../types/repartidor';
import { formatAppError } from '../utils/errors';
import { joinPoolRoute, parseJoinPoolUrl } from '../utils/join-pool-url';
import PoolJoinEntryCard from '../components/PoolJoinEntryCard';
import JoinRequestBanner from '../components/JoinRequestBanner';
import { complianceEventLabel } from '../utils/compliance-labels';
import { getCachedQuery } from '../services/query-cache';
import { useRouter } from 'expo-router';
import { riderUi } from '../theme/rider-ui';

type Props = {
  onBack: () => void;
};

const LEAVE_CONFIRM_WORD = 'CONFIRMAR';

function SectionDivider() {
  return <View style={styles.divider} />;
}

function StatChip({
  icon,
  label,
  value,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.statChip}>
      <MaterialCommunityIcons name={icon} size={18} color={riderUi.accent} />
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function ScreenHeader({ onBack, title, subtitle }: { onBack: () => void; title: string; subtitle?: string }) {
  return (
    <>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <MaterialCommunityIcons name="arrow-left" size={20} color={riderUi.accent} />
        <Text style={styles.backText}>Volver</Text>
      </TouchableOpacity>
      <Text style={styles.pageTitle}>{title}</Text>
      {subtitle ? <Text style={styles.pageSub}>{subtitle}</Text> : null}
    </>
  );
}

export default function MiPoolScreen({ onBack }: Props) {
  const router = useRouter();
  const { repartidor, recargarRepartidor } = useAuth();
  const [inviteInput, setInviteInput] = useState('');
  const poolId = repartidor?.pool_id;
  const [pool, setPool] = useState<PoolInfo | null>(null);
  const [bookings, setBookings] = useState<ShiftReservation[]>([]);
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
  const activeBooking = bookings.find((b) => b.checked_in_at && !b.checked_out_at);
  const poolDisplayName = pool?.name ?? (poolId ? `Pool #${poolId}` : 'Mi pool');

  const load = useCallback(async (opts?: { force?: boolean }) => {
    if (!poolId || !repartidor) {
      setLoading(false);
      return;
    }
    const poolCacheKey = `pool:${poolId}`;
    const cachedPool = getCachedQuery<PoolInfo>(poolCacheKey);
    const cachedShifts = getCachedQuery<ShiftReservation[]>('shift-reservations');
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
        shiftApi.myReservations({ force: opts?.force }),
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
    if (!leaveConfirmOk || leavingPool || poolId == null) return;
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
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader
            onBack={onBack}
            title="Mi pool"
            subtitle="Unite a una cooperativa para recibir pedidos y reservar turnos."
          />

          <View style={styles.emptyHeroCard}>
            <View style={styles.emptyIconWrap}>
              <MaterialCommunityIcons name="office-building-outline" size={32} color={riderUi.accent} />
            </View>
            <Text style={styles.emptyHeroTitle}>Sin pool asignado</Text>
            <Text style={styles.emptyHeroText}>
              Explorá pools cercanos o ingresá con un link de invitación del administrador.
            </Text>
          </View>

          <JoinRequestBanner
            onComplete={(pid, rid) =>
              router.push(`/completar-ingreso-pool?poolId=${pid}&requestId=${rid}`)
            }
            onViewRequests={() => router.push('/explorar-pools')}
          />
          <PoolJoinEntryCard
            inviteInput={inviteInput}
            onInviteInputChange={setInviteInput}
            onExplore={() => router.push('/explorar-pools')}
            onJoinInvite={handleUnirsePool}
            blocked={repartidor?.pool_join_blocked === true}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader onBack={onBack} title="Mi pool" />

        {loading ? (
          <ActivityIndicator size="large" color={riderUi.accent} style={styles.loader} />
        ) : (
          <>
            {blocked && (
              <View style={styles.blockedBanner}>
                <MaterialCommunityIcons name="alert-circle" size={22} color={riderUi.danger} />
                <View style={styles.blockedTextCol}>
                  <Text style={styles.blockedTitle}>Liquidación de efectivo bloqueada</Text>
                  <Text style={styles.blockedText}>
                    No vas a recibir nuevos pedidos hasta regularizar con el administrador del pool.
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.unifiedCard}>
              <View style={styles.hero}>
                <View style={styles.heroIcon}>
                  <MaterialCommunityIcons name="office-building" size={28} color="#fff" />
                </View>
                <View style={styles.heroText}>
                  <Text style={styles.heroName}>{poolDisplayName}</Text>
                  <View
                    style={[
                      styles.statusPill,
                      activeBooking ? styles.statusPillActive : styles.statusPillIdle,
                    ]}
                  >
                    <View
                      style={[
                        styles.statusDot,
                        activeBooking ? styles.statusDotActive : styles.statusDotIdle,
                      ]}
                    />
                    <Text
                      style={[
                        styles.statusPillText,
                        activeBooking ? styles.statusPillTextActive : styles.statusPillTextIdle,
                      ]}
                    >
                      {activeBooking ? 'En turno activo' : 'Sin check-in ahora'}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.statsRow}>
                {pool?.hourly_rate != null ? (
                  <StatChip
                    icon="cash"
                    label="Tarifa"
                    value={`$${pool.hourly_rate}/h`}
                  />
                ) : null}
                {pool?.operation_radius_meters != null ? (
                  <StatChip
                    icon="map-marker-radius"
                    label="Zona"
                    value={`${pool.operation_radius_meters} m`}
                  />
                ) : null}
              </View>

              <SectionDivider />

              <TouchableOpacity style={styles.termsRow} onPress={() => void openTerms()}>
                <View style={styles.termsIcon}>
                  <MaterialCommunityIcons name="file-document-outline" size={20} color={riderUi.accent} />
                </View>
                <View style={styles.termsTextCol}>
                  <Text style={styles.termsLabel}>Reglamento del pool</Text>
                  <Text style={styles.termsHint}>
                    Versión {termsVersion ?? '…'} · Tocá para leer
                  </Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={22} color={riderUi.inkSoft} />
              </TouchableOpacity>

              {compliance.length > 0 ? (
                <>
                  <SectionDivider />
                  <Text style={styles.sectionTitle}>Avisos de cumplimiento</Text>
                  <View style={styles.eventsList}>
                    {compliance.map((item) => (
                      <View key={item.id} style={styles.eventCard}>
                        <MaterialCommunityIcons
                          name="bell-alert-outline"
                          size={18}
                          color="#d97706"
                        />
                        <View style={styles.eventBody}>
                          <Text style={styles.eventCode}>{complianceEventLabel(item.code)}</Text>
                          <Text style={styles.eventDate}>
                            {new Date(item.occurred_at).toLocaleString('es-AR')}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}
            </View>

            <View style={styles.dangerZone}>
              <Text style={styles.dangerTitle}>Zona de riesgo</Text>
              <Text style={styles.dangerHint}>
                Al abandonar el pool se cancelan tus turnos y dejás de recibir pedidos.
              </Text>
              <TouchableOpacity
                style={[styles.leaveBtn, (!canLeavePool || leavingPool) && styles.leaveBtnDisabled]}
                onPress={handleAbandonarPool}
                disabled={leavingPool}
              >
                <MaterialCommunityIcons name="exit-run" size={18} color={riderUi.danger} />
                <Text style={styles.leaveBtnText}>
                  {leavingPool ? 'Abandonando…' : 'Abandonar pool'}
                </Text>
              </TouchableOpacity>
              {!canLeavePool && (
                <Text style={styles.leaveHint}>
                  Necesitás $0 de efectivo en mano para salir (ahora tenés ${cashAmount.toFixed(2)}).
                </Text>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <Modal
        visible={leaveConfirmModal}
        animationType="slide"
        onRequestClose={cerrarModalAbandonar}
      >
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.leaveModalHeader}>
            <MaterialCommunityIcons name="alert-octagon-outline" size={28} color={riderUi.danger} />
            <Text style={styles.leaveModalTitle}>Abandonar pool</Text>
          </View>
          <Text style={styles.leaveModalWarning}>
            Vas a salir de {poolDisplayName}. Esta acción no se puede deshacer.
          </Text>
          <View style={styles.bulletList}>
            <Text style={styles.leaveModalBullet}>· Se cancelarán todos tus turnos reservados</Text>
            <Text style={styles.leaveModalBullet}>· Dejarás de recibir pedidos de este pool</Text>
            <Text style={styles.leaveModalBullet}>· Para volver necesitás una nueva invitación</Text>
          </View>
          <Text style={styles.leaveModalPrompt}>
            Escribí <Text style={styles.leaveModalKeyword}>{LEAVE_CONFIRM_WORD}</Text> para continuar:
          </Text>
          <TextInput
            style={styles.leaveConfirmInput}
            value={leaveConfirmText}
            onChangeText={setLeaveConfirmText}
            placeholder={LEAVE_CONFIRM_WORD}
            placeholderTextColor={riderUi.inkSoft}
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
          <Text style={styles.modalTitle}>
            Reglamento {termsVersion ? `(v${termsVersion})` : ''}
          </Text>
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
  safe: { flex: 1, backgroundColor: riderUi.bg },
  scroll: { padding: 16, paddingBottom: 36 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  backText: { color: riderUi.accent, fontSize: 15, fontWeight: '600' },
  pageTitle: { fontSize: 26, fontWeight: '800', color: riderUi.ink, marginBottom: 4 },
  pageSub: { fontSize: 14, color: riderUi.inkMuted, lineHeight: 20, marginBottom: 16 },
  loader: { marginTop: 40 },
  emptyHeroCard: {
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
    ...riderUi.shadow,
  },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: riderUi.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyHeroTitle: { fontSize: 18, fontWeight: '800', color: riderUi.ink },
  emptyHeroText: {
    fontSize: 14,
    color: riderUi.inkMuted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  blockedBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  blockedTextCol: { flex: 1 },
  blockedTitle: { fontWeight: '700', color: riderUi.danger, fontSize: 15 },
  blockedText: { color: '#991b1b', fontSize: 13, marginTop: 4, lineHeight: 18 },
  unifiedCard: {
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 18,
    ...riderUi.shadow,
  },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: riderUi.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: { flex: 1, gap: 8 },
  heroName: { fontSize: 20, fontWeight: '800', color: riderUi.ink },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  statusPillActive: { backgroundColor: '#d1fae5' },
  statusPillIdle: { backgroundColor: '#f1f5f9' },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusDotActive: { backgroundColor: riderUi.success },
  statusDotIdle: { backgroundColor: riderUi.inkSoft },
  statusPillText: { fontSize: 12, fontWeight: '700' },
  statusPillTextActive: { color: riderUi.success },
  statusPillTextIdle: { color: riderUi.inkMuted },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
  },
  statChip: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  statLabel: { fontSize: 11, fontWeight: '600', color: riderUi.inkSoft, textTransform: 'uppercase' },
  statValue: { fontSize: 15, fontWeight: '700', color: riderUi.ink },
  divider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginVertical: 16,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  termsIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: riderUi.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  termsTextCol: { flex: 1 },
  termsLabel: { fontSize: 15, fontWeight: '700', color: riderUi.ink },
  termsHint: { fontSize: 13, color: riderUi.inkMuted, marginTop: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: riderUi.ink, marginBottom: 10 },
  eventsList: { gap: 8 },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#fffbeb',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  eventBody: { flex: 1 },
  eventCode: { fontWeight: '700', fontSize: 14, color: '#92400e' },
  eventDate: { fontSize: 12, color: '#b45309', marginTop: 4 },
  dangerZone: {
    marginTop: 20,
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 16,
    borderWidth: 1,
    borderColor: '#fecaca',
    ...riderUi.shadow,
  },
  dangerTitle: { fontSize: 14, fontWeight: '800', color: riderUi.danger },
  dangerHint: { fontSize: 13, color: riderUi.inkMuted, marginTop: 6, lineHeight: 18 },
  leaveBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fca5a5',
    backgroundColor: '#fef2f2',
  },
  leaveBtnDisabled: { borderColor: '#e2e8f0', backgroundColor: '#f8fafc', opacity: 0.7 },
  leaveBtnText: { color: riderUi.danger, fontWeight: '700', fontSize: 15 },
  leaveHint: { fontSize: 12, color: riderUi.inkMuted, marginTop: 10, textAlign: 'center', lineHeight: 17 },
  modalSafe: { flex: 1, padding: 16, backgroundColor: riderUi.surface },
  modalTitle: { fontSize: 22, fontWeight: '800', marginBottom: 12, color: riderUi.ink },
  modalScroll: { flex: 1, marginBottom: 12 },
  termsBody: { fontSize: 15, lineHeight: 24, color: riderUi.ink },
  btn: {
    backgroundColor: riderUi.accent,
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnText: { color: '#fff', fontWeight: '700' },
  btnGhost: { padding: 12, alignItems: 'center', marginTop: 8 },
  btnGhostText: { color: riderUi.accent, fontWeight: '600', fontSize: 15 },
  leaveModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  leaveModalTitle: { fontSize: 22, fontWeight: '800', color: riderUi.danger },
  leaveModalWarning: { fontSize: 16, fontWeight: '600', color: riderUi.ink, lineHeight: 22 },
  bulletList: { marginTop: 12, gap: 4 },
  leaveModalBullet: { fontSize: 14, color: riderUi.inkMuted, lineHeight: 20 },
  leaveModalPrompt: { fontSize: 14, color: riderUi.ink, marginTop: 20, marginBottom: 8 },
  leaveModalKeyword: { fontWeight: '800', color: riderUi.danger },
  leaveConfirmInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 1,
    backgroundColor: '#f8fafc',
    color: riderUi.ink,
  },
  leaveConfirmBtn: {
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: riderUi.danger,
    alignItems: 'center',
  },
  leaveConfirmBtnDisabled: { backgroundColor: '#e2e8f0' },
  leaveConfirmBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  leaveConfirmBtnTextDisabled: { color: riderUi.inkSoft },
});
