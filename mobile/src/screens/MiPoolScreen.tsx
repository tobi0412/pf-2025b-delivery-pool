import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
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
import { appendCursorPage, parseCursorPage } from '../utils/cursor-page';
import { getCachedQuery } from '../services/query-cache';
import { useRouter } from 'expo-router';
import { riderUi } from '../theme/rider-ui';
import RiderFormSheet, {
  RiderFormField,
  RiderFormSheetFooter,
  riderFormInputStyle,
} from '../components/RiderFormSheet';

const COMPLIANCE_PAGE_SIZE = 20;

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
  const [complianceHasMore, setComplianceHasMore] = useState(false);
  const [complianceLoadingMore, setComplianceLoadingMore] = useState(false);
  const complianceCursorRef = useRef<number | null>(null);
  const [leavingPool, setLeavingPool] = useState(false);
  const [leaveConfirmModal, setLeaveConfirmModal] = useState(false);
  const [leaveConfirmText, setLeaveConfirmText] = useState('');

  const leaveConfirmOk =
    leaveConfirmText.trim().toUpperCase() === LEAVE_CONFIRM_WORD;

  const blocked = repartidor?.cash_settlement_blocked === true;
  const cashAmount = riderCashAmount(repartidor);
  const canLeavePool = cashAmount === 0;
  const activeBooking = bookings.find((b) => b.checked_in && !b.checked_out_at);
  const poolDisplayName = pool?.name ?? (poolId ? `Pool #${poolId}` : 'Mi pool');

  const load = useCallback(async (opts?: { force?: boolean }) => {
    if (!poolId || !repartidor) {
      setLoading(false);
      return;
    }
    const poolCacheKey = `pool:${poolId}`;
    const cachedPool = getCachedQuery<PoolInfo>(poolCacheKey);
    const cachedShifts = getCachedQuery<ShiftReservation[]>('shift-reservations');
    const cachedEvents = getCachedQuery<unknown>('compliance-events');
    if (!opts?.force) {
      if (cachedPool) setPool(cachedPool);
      if (cachedShifts) setBookings(cachedShifts);
      if (cachedEvents) {
        const page = parseCursorPage<ComplianceEvent>(cachedEvents);
        setCompliance(page.items);
        setComplianceHasMore(page.has_more);
        complianceCursorRef.current = page.next_cursor;
      }
      if (cachedPool || cachedShifts) setLoading(false);
      else setLoading(true);
    } else {
      setLoading(true);
    }
    try {
      const [poolData, shifts, terms, eventsPage] = await Promise.all([
        poolApi.get(poolId, { force: opts?.force }),
        shiftApi.myReservations({ force: opts?.force }),
        poolApi.terms(poolId, { force: opts?.force }).catch(() => null),
        poolApi
          .myComplianceEventsPage(null, COMPLIANCE_PAGE_SIZE, { force: opts?.force })
          .catch(() => ({ items: [] as ComplianceEvent[], has_more: false, next_cursor: null })),
      ]);
      setPool(poolData);
      if (terms) {
        setTermsVersion(terms.terms_version);
      }
      setBookings(shifts);
      setCompliance(eventsPage.items);
      setComplianceHasMore(eventsPage.has_more);
      complianceCursorRef.current = eventsPage.next_cursor;
    } catch (e) {
      if (!cachedPool && !cachedShifts) {
        Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo cargar el pool');
      }
    } finally {
      setLoading(false);
    }
  }, [poolId, repartidor]);

  const loadMoreCompliance = useCallback(async () => {
    if (!complianceHasMore || complianceLoadingMore || complianceCursorRef.current == null) return;
    setComplianceLoadingMore(true);
    try {
      const page = await poolApi.myComplianceEventsPage(
        complianceCursorRef.current,
        COMPLIANCE_PAGE_SIZE
      );
      setCompliance((current) => appendCursorPage(current, page));
      setComplianceHasMore(page.has_more);
      complianceCursorRef.current = page.next_cursor;
    } catch {
      // Mantener lo ya cargado si falla una página extra.
    } finally {
      setComplianceLoadingMore(false);
    }
  }, [complianceHasMore, complianceLoadingMore]);

  const handleComplianceScroll = useCallback(
    (offsetY: number, viewportHeight: number, contentHeight: number) => {
      if (contentHeight <= viewportHeight) return;
      const nearBottom = offsetY + viewportHeight >= contentHeight - 48;
      if (nearBottom) void loadMoreCompliance();
    },
    [loadMoreCompliance]
  );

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
        shiftApi.invalidateReservationsCache();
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
                  <View style={styles.complianceHeader}>
                    <Text style={styles.sectionTitle}>Avisos de cumplimiento</Text>
                    <View style={styles.complianceCount}>
                      <Text style={styles.complianceCountText}>
                        {compliance.length}
                        {complianceHasMore ? '+' : ''}
                      </Text>
                    </View>
                  </View>
                  <ScrollView
                    style={styles.complianceScroll}
                    contentContainerStyle={styles.complianceScrollContent}
                    nestedScrollEnabled
                    showsVerticalScrollIndicator
                    scrollEventThrottle={16}
                    onContentSizeChange={(_, contentHeight) => {
                      if (contentHeight <= 220 && complianceHasMore && !complianceLoadingMore) {
                        void loadMoreCompliance();
                      }
                    }}
                    onScroll={(event) => {
                      const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
                      handleComplianceScroll(
                        contentOffset.y,
                        layoutMeasurement.height,
                        contentSize.height
                      );
                    }}
                  >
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
                    {complianceLoadingMore ? (
                      <ActivityIndicator size="small" color="#d97706" style={styles.complianceLoader} />
                    ) : null}
                  </ScrollView>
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

      <RiderFormSheet
        visible={leaveConfirmModal}
        onClose={cerrarModalAbandonar}
        title="Abandonar pool"
        subtitle={`Vas a salir de ${poolDisplayName}. Esta acción no se puede deshacer.`}
        icon="alert-octagon-outline"
        variant="danger"
        footer={
          <RiderFormSheetFooter
            primaryLabel="Abandonar pool definitivamente"
            onPrimary={confirmarAbandonarPool}
            primaryDisabled={!leaveConfirmOk}
            primaryLoading={leavingPool}
            primaryLoadingLabel="Abandonando…"
            primaryVariant="danger"
            onSecondary={cerrarModalAbandonar}
            secondaryDisabled={leavingPool}
          />
        }
      >
        <View style={styles.bulletList}>
          <Text style={styles.leaveModalBullet}>· Se cancelarán todos tus turnos reservados</Text>
          <Text style={styles.leaveModalBullet}>· Dejarás de recibir pedidos de este pool</Text>
          <Text style={styles.leaveModalBullet}>· Para volver necesitás una nueva invitación</Text>
        </View>
        <RiderFormField
          label={`Escribí ${LEAVE_CONFIRM_WORD}`}
          hint="En mayúsculas, sin espacios extra."
        >
          <TextInput
            style={riderFormInputStyle()}
            value={leaveConfirmText}
            onChangeText={setLeaveConfirmText}
            placeholder={LEAVE_CONFIRM_WORD}
            placeholderTextColor={riderUi.inkSoft}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!leavingPool}
          />
        </RiderFormField>
      </RiderFormSheet>

      <RiderFormSheet
        visible={termsModal}
        onClose={() => setTermsModal(false)}
        title="Reglamento del pool"
        subtitle={termsVersion ? `Versión ${termsVersion}` : 'Normas de la cooperativa'}
        icon="file-document-outline"
        footer={
          <RiderFormSheetFooter
            primaryLabel="Cerrar"
            onPrimary={() => setTermsModal(false)}
            showSecondary={false}
          />
        }
      >
        <View style={styles.termsDoc}>
          <Text style={styles.termsBody}>
            {termsText?.trim() || 'Sin texto de reglamento cargado para este pool.'}
          </Text>
        </View>
      </RiderFormSheet>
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
  sectionTitle: { fontSize: 15, fontWeight: '700', color: riderUi.ink },
  complianceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  complianceCount: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  complianceCountText: { fontSize: 12, fontWeight: '800', color: '#b45309' },
  complianceScroll: { maxHeight: 220 },
  complianceScrollContent: { gap: 8, paddingBottom: 4 },
  complianceLoader: { paddingVertical: 8 },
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
  termsDoc: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  termsBody: { fontSize: 15, lineHeight: 24, color: riderUi.ink },
  bulletList: { marginBottom: 8, gap: 6 },
  leaveModalBullet: { fontSize: 14, color: riderUi.inkMuted, lineHeight: 20 },
});
