import React, { useCallback, useEffect, useMemo, useReducer } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, View, type ListRenderItem } from 'react-native';
import OpacityPressable from '../components/OpacityPressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import {
  liquidationApi,
  type RiderPayPreview,
  type LiquidationRow,
  type RiderPayLine,
} from '../services/liquidation.service';
import { formatAppError } from '../utils/errors';
import { riderUi } from '../theme/rider-ui';
import {
  initialMisLiquidacionesState,
  misLiquidacionesReducer,
} from './mis-liquidaciones-state';

type Props = {
  onBack: () => void;
};

const money = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});

function formatMoney(value?: number | null): string {
  if (value == null || Number.isNaN(value)) return '-';
  return money.format(value);
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function statusLabel(status: string): string {
  if (status === 'OPEN') return 'En curso';
  if (status === 'CLOSED') return 'Cerrada';
  return status;
}

function periodLabel(row: LiquidationRow): string {
  return `${formatDate(row.period_start)} al ${formatDate(row.period_end)}`;
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel} numberOfLines={2}>
        {label}
      </Text>
      <Text style={styles.detailValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
        {value}
      </Text>
    </View>
  );
}

function RefreshableScroll({
  refreshing,
  onRefresh,
  children,
}: {
  refreshing: boolean;
  onRefresh: () => void;
  children: React.ReactNode;
}) {
  const refreshControl = useMemo(
    () => <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />,
    [refreshing, onRefresh],
  );

  return (
    <ScrollView contentContainerStyle={styles.scroll} refreshControl={refreshControl}>
      {children}
    </ScrollView>
  );
}

export default function MisLiquidacionesScreen({ onBack }: Props) {
  const { repartidor } = useAuth();
  const poolId = repartidor?.pool_id ?? null;
  const riderId = repartidor?.id ?? null;
  const [state, dispatch] = useReducer(misLiquidacionesReducer, initialMisLiquidacionesState);
  const { liquidations, selectedId, honorarios, loading, detailLoading, refreshing, error } = state;

  const selected = liquidations.find((l) => l.id === selectedId) ?? null;
  const riderLine = useMemo<RiderPayLine | null>(() => {
    if (!honorarios || riderId == null) return null;
    return honorarios.riders.find((line) => line.rider_id === riderId) ?? honorarios.riders[0] ?? null;
  }, [honorarios, riderId]);

  const load = useCallback(
    async (opts?: { refresh?: boolean }) => {
      if (!poolId) {
        dispatch({ type: 'load_end' });
        return;
      }
      try {
        dispatch({ type: 'load_start', refresh: opts?.refresh === true });
        const rows = await liquidationApi.listByPool(poolId);
        const nextId =
          selectedId && rows.some((row) => row.id === selectedId)
            ? selectedId
            : rows.find((row) => row.status === 'OPEN')?.id ?? rows[0]?.id ?? null;
        let detail: RiderPayPreview | null = null;
        if (nextId != null) {
          detail = await liquidationApi.riderPay(nextId);
        }
        dispatch({
          type: 'load_success',
          liquidations: rows,
          selectedId: nextId,
          honorarios: detail,
        });
      } catch (err) {
        dispatch({
          type: 'set_error',
          error: formatAppError(err) || 'No se pudieron cargar tus liquidaciones.',
        });
      } finally {
        dispatch({ type: 'load_end' });
      }
    },
    [poolId, selectedId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const selectLiquidation = useCallback(async (id: number) => {
    dispatch({ type: 'select_start', id });
    try {
      dispatch({ type: 'select_success', honorarios: await liquidationApi.riderPay(id) });
    } catch (err) {
      dispatch({
        type: 'select_error',
        error: formatAppError(err) || 'No se pudo cargar el detalle.',
      });
    } finally {
      dispatch({ type: 'select_end' });
    }
  }, []);

  const renderPeriod = useCallback<ListRenderItem<LiquidationRow>>(
    ({ item: row }) => {
      const active = row.id === selectedId;
      return (
        <OpacityPressable
          style={[styles.periodPill, active && styles.periodPillActive]}
          onPress={() => void selectLiquidation(row.id)}
        >
          <Text style={[styles.periodText, active && styles.periodTextActive]}>
            {periodLabel(row)}
          </Text>
          <Text style={[styles.periodStatus, active && styles.periodTextActive]}>
            {statusLabel(row.status)}
          </Text>
        </OpacityPressable>
      );
    },
    [selectedId, selectLiquidation],
  );

  const handleRefresh = useCallback(() => {
    void load({ refresh: true });
  }, [load]);

  const noPoolContent = (
    <ScrollView contentContainerStyle={styles.scroll}>
      <OpacityPressable style={styles.backBtn} onPress={onBack}>
        <MaterialCommunityIcons name="arrow-left" size={20} color={riderUi.accent} />
        <Text style={styles.backText}>Volver</Text>
      </OpacityPressable>
      <View style={styles.emptyCard}>
        <MaterialCommunityIcons name="wallet-outline" size={34} color={riderUi.inkSoft} />
        <Text style={styles.emptyTitle}>Sin pool activo</Text>
        <Text style={styles.emptyText}>Cuando te sumes a un pool vas a ver aca tus cobros.</Text>
      </View>
    </ScrollView>
  );

  if (!poolId) {
    return <SafeAreaView style={styles.safe}>{noPoolContent}</SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <RefreshableScroll refreshing={refreshing} onRefresh={handleRefresh}>
        <OpacityPressable style={styles.backBtn} onPress={onBack}>
          <MaterialCommunityIcons name="arrow-left" size={20} color={riderUi.accent} />
          <Text style={styles.backText}>Volver</Text>
        </OpacityPressable>
        <Text style={styles.title}>Mis liquidaciones</Text>
        <Text style={styles.subtitle}>Cobro de honorarios y detalle del calculo por periodo.</Text>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={riderUi.accent} />
            <Text style={styles.loadingText}>Cargando tus liquidaciones…</Text>
          </View>
        ) : (
          <>
            {error ? (
              <View style={styles.errorBox}>
                <MaterialCommunityIcons name="alert-circle" size={20} color={riderUi.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.periodRail}
              data={liquidations}
              keyExtractor={(row) => String(row.id)}
              renderItem={renderPeriod}
            />

            {detailLoading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color={riderUi.accent} />
                <Text style={styles.loadingText}>Calculando honorarios del periodo…</Text>
              </View>
            ) : !selected || !riderLine ? (
              <View style={styles.emptyCard}>
                <MaterialCommunityIcons name="script-text-outline" size={34} color={riderUi.inkSoft} />
                <Text style={styles.emptyTitle}>Sin honorarios calculados</Text>
                <Text style={styles.emptyText}>Todavia no hay datos para el periodo seleccionado.</Text>
              </View>
            ) : (
              <>
                <View style={styles.heroCard}>
                  <View style={styles.heroIcon}>
                    <MaterialCommunityIcons name="cash-multiple" size={28} color="#fff" />
                  </View>
                  <View style={styles.heroText}>
                    <Text style={styles.heroLabel}>A cobrar</Text>
                    <Text style={styles.heroAmount}>{formatMoney(riderLine.net_honorarium)}</Text>
                    <Text style={styles.heroHint}>
                      {periodLabel(selected)} · {honorarios?.preview ? 'preview en vivo' : 'cerrada'}
                    </Text>
                  </View>
                </View>

                {(riderLine.cash_settlement_blocked || riderLine.hours_payment_blocked) && (
                  <View style={styles.warningBox}>
                    <MaterialCommunityIcons name="lock-alert-outline" size={20} color={riderUi.danger} />
                    <Text style={styles.warningText}>
                      El pago figura bloqueado. Regularizalo con el administrador del pool.
                    </Text>
                  </View>
                )}

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Detalle del calculo</Text>
                  <DetailRow label="Horas facturadas" value={`${riderLine.hours_billed}`} />
                  <DetailRow label="Tarifa por hora" value={formatMoney(riderLine.hourly_rate)} />
                  <DetailRow label="Turnos completados" value={`${riderLine.slots_completed}`} />
                  <DetailRow label="Bruto" value={formatMoney(riderLine.gross_honorarium)} />
                  <DetailRow label="Penalizaciones" value={formatMoney(riderLine.penalties_total)} />
                  <DetailRow label="Bonificaciones" value={formatMoney(riderLine.bonuses_total)} />
                  <DetailRow label="Compensacion efectivo" value={formatMoney(riderLine.cash_compensation)} />
                  <DetailRow label="Neto" value={formatMoney(riderLine.net_honorarium)} />
                </View>

                {honorarios?.adjustments?.length ? (
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Ajustes</Text>
                    {honorarios.adjustments.map((adj) => (
                      <View key={adj.id} style={styles.adjustmentRow}>
                        <View style={styles.adjustmentMain}>
                          <Text style={styles.adjustmentCode} numberOfLines={1}>
                            {adj.code}
                          </Text>
                          <Text style={styles.adjustmentNotes} numberOfLines={2}>
                            {adj.notes ?? 'Sin notas'}
                          </Text>
                        </View>
                        <Text
                          style={styles.adjustmentAmount}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.85}
                        >
                          {formatMoney(adj.amount)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </>
        )}
      </RefreshableScroll>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: riderUi.bg },
  scroll: { padding: 20, paddingBottom: 36 },
  backBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingRight: 12,
  },
  backText: { color: riderUi.accent, fontWeight: '800' },
  title: { color: riderUi.ink, fontSize: 30, fontWeight: '900', letterSpacing: 0 },
  subtitle: { marginTop: 6, color: riderUi.inkMuted, fontSize: 15, lineHeight: 21 },
  loadingBox: { marginTop: 40, alignItems: 'center', gap: 12 },
  loadingText: { color: riderUi.inkMuted, fontWeight: '700', textAlign: 'center' },
  errorBox: {
    marginTop: 18,
    flexDirection: 'row',
    gap: 10,
    borderRadius: riderUi.radiusSm,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    padding: 12,
  },
  errorText: { flex: 1, color: riderUi.danger, fontWeight: '700' },
  periodRail: { gap: 10, paddingVertical: 18 },
  periodPill: {
    minWidth: 150,
    borderRadius: riderUi.radiusSm,
    borderWidth: 1,
    borderColor: '#dbe3ef',
    backgroundColor: riderUi.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  periodPillActive: { borderColor: riderUi.accent, backgroundColor: riderUi.accentSoft },
  periodText: { color: riderUi.ink, fontWeight: '800', fontSize: 12 },
  periodStatus: { marginTop: 4, color: riderUi.inkMuted, fontSize: 11, fontWeight: '700' },
  periodTextActive: { color: riderUi.accent },
  heroCard: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    borderRadius: riderUi.radius,
    backgroundColor: riderUi.sidebar,
    padding: 18,
    ...riderUi.shadow,
  },
  heroIcon: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: riderUi.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: { flex: 1 },
  heroLabel: { color: riderUi.sidebarMuted, fontWeight: '800', textTransform: 'uppercase', fontSize: 11 },
  heroAmount: { marginTop: 2, color: '#fff', fontSize: 30, fontWeight: '900' },
  heroHint: { marginTop: 4, color: riderUi.sidebarInk, fontSize: 12, fontWeight: '700' },
  warningBox: {
    marginTop: 14,
    flexDirection: 'row',
    gap: 10,
    borderRadius: riderUi.radiusSm,
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    padding: 12,
  },
  warningText: { flex: 1, color: '#9a3412', fontWeight: '700', lineHeight: 19 },
  card: {
    marginTop: 14,
    borderRadius: riderUi.radius,
    backgroundColor: riderUi.surface,
    padding: 16,
    ...riderUi.shadow,
  },
  cardTitle: { color: riderUi.ink, fontSize: 17, fontWeight: '900', marginBottom: 8 },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#eef2f7',
    paddingVertical: 11,
  },
  detailLabel: { flex: 1, minWidth: 0, color: riderUi.inkMuted, fontWeight: '700' },
  detailValue: {
    flexShrink: 0,
    maxWidth: '48%',
    color: riderUi.ink,
    fontWeight: '900',
    textAlign: 'right',
  },
  adjustmentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#eef2f7',
    paddingVertical: 12,
  },
  adjustmentMain: { flex: 1, minWidth: 0 },
  adjustmentCode: { color: riderUi.ink, fontWeight: '900' },
  adjustmentNotes: { marginTop: 3, color: riderUi.inkMuted, fontSize: 12 },
  adjustmentAmount: {
    flexShrink: 0,
    maxWidth: '42%',
    color: riderUi.ink,
    fontWeight: '900',
    textAlign: 'right',
  },
  emptyCard: {
    marginTop: 22,
    alignItems: 'center',
    borderRadius: riderUi.radius,
    backgroundColor: riderUi.surface,
    padding: 24,
    ...riderUi.shadow,
  },
  emptyTitle: { marginTop: 10, color: riderUi.ink, fontWeight: '900', fontSize: 18 },
  emptyText: { marginTop: 6, color: riderUi.inkMuted, textAlign: 'center', lineHeight: 20 },
});
