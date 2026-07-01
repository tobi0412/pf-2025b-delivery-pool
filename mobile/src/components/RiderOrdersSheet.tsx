import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ScrollView,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { PedidoResponse, OrderStatusType } from '../types/pedido';
import { OrderStatus, pedidoAmount, isRiderWaitingOnMerchantStatus } from '../types/pedido';
import type { OrderSnapshot } from '../offline/types';
import { canReportIncident } from '../offline/status-rank';
import {
  riderAwaitingMerchantPanelBody,
  riderAwaitingMerchantPanelTitle,
} from '../constants/incident-codes';
import type { Coordinates } from '../services/geocoding.service';
import {
  isWithinStopRadius,
  stopForPedido,
  type RiderRoutePlan,
} from '../utils/rider-route-plan';
import type { RiderNavInstruction } from './RiderMapView';
import type { SheetSnap } from './RiderDraggableSheet';
import RiderSheetHint from './RiderSheetHint';
import { riderUi } from '../theme/rider-ui';
import WhatsAppContactButton from './WhatsAppContactButton';
import { riderBusinessWhatsAppMessage } from '../utils/whatsapp';

type Props = {
  plan: RiderRoutePlan | null;
  pedidosActivos: PedidoResponse[];
  pendientes: PedidoResponse[];
  repartidorLocation: Coordinates | null;
  navigationActive: boolean;
  navInstruction: RiderNavInstruction | null;
  onStartNavigation: () => void;
  onEndNavigation: () => void;
  onRetirarEnComercio: (businessId: number, orderIds: number[]) => void;
  onEntregar: (pedidoId: number) => void;
  onIncidencia: (pedidoId: number) => void;
  getEstadoColor: (estado: string) => string;
  getEstadoTexto: (estado: string) => string;
  cycleSnap: () => void;
  snap: SheetSnap;
};

function SheetSectionTitle({
  icon,
  title,
  count,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  count?: number;
}) {
  return (
    <View style={sectionStyles.header}>
      <MaterialCommunityIcons name={icon} size={18} color={riderUi.accent} />
      <Text style={sectionStyles.title}>{title}</Text>
      {count != null && count > 0 ? (
        <View style={sectionStyles.badge}>
          <Text style={sectionStyles.badgeText}>{count}</Text>
        </View>
      ) : null}
    </View>
  );
}

function effectiveStatus(p: PedidoResponse | OrderSnapshot): OrderStatusType {
  return ('_localStatus' in p && p._localStatus) || p.status;
}

function formatCountdown(deadlineIso: string): string {
  const ms = new Date(deadlineIso).getTime() - Date.now();
  if (ms <= 0) return '0:00';
  const totalSec = Math.ceil(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

function IncidentLink({
  pedidoId,
  label,
  onIncidencia,
}: {
  pedidoId: number;
  label?: string;
  onIncidencia: (pedidoId: number) => void;
}) {
  return (
    <Pressable
      onPress={() => onIncidencia(pedidoId)}
      style={styles.incidenciaTouch}
      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
    >
      <Text style={styles.incidenciaLink}>{label ?? 'Reportar incidencia'}</Text>
    </Pressable>
  );
}

const sectionStyles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    marginBottom: 10,
  },
  title: { flex: 1, fontSize: 15, fontWeight: '800', color: riderUi.ink },
  badge: {
    backgroundColor: riderUi.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgeText: { fontSize: 11, fontWeight: '800', color: riderUi.accent },
});

export default function RiderOrdersSheet({
  plan,
  pedidosActivos,
  pendientes,
  repartidorLocation,
  navigationActive,
  navInstruction,
  onStartNavigation,
  onEndNavigation,
  onRetirarEnComercio,
  onEntregar,
  onIncidencia,
  getEstadoColor,
  getEstadoTexto,
  cycleSnap,
  snap,
}: Props) {
  const siguiente = plan?.siguienteParada ?? null;
  const inRange = isWithinStopRadius(repartidorLocation, siguiente);
  const waitingOrders = pedidosActivos.filter((p) =>
    isRiderWaitingOnMerchantStatus(effectiveStatus(p))
  );
  const enModoEsperaComercio = waitingOrders.length > 0 && !siguiente;
  const primaryWaiting = waitingOrders[0] ?? null;
  const waitingDeadline =
    primaryWaiting?.address_correction_deadline_at ??
    primaryWaiting?.merchant_remediation_deadline_at ??
    primaryWaiting?.merchant_closed_confirm_deadline_at ??
    null;

  const ctaLabel = (() => {
    if (!siguiente) return null;
    if (siguiente.kind === 'pickup') {
      return `Retiré pedidos en ${siguiente.businessName}`;
    }
    return `Entregué pedido #${siguiente.orderIds[0]}`;
  })();

  const handlePrimaryCta = () => {
    if (!siguiente || !inRange) return;
    if (siguiente.kind === 'pickup') {
      onRetirarEnComercio(siguiente.businessId, siguiente.orderIds);
    } else {
      onEntregar(siguiente.orderIds[0]);
    }
  };

  const canNavigate = siguiente != null && repartidorLocation != null;

  const expandLabel =
    snap === 'expanded'
      ? 'Deslizá hacia abajo o tocá para achicar'
      : snap === 'half'
        ? 'Deslizá para ver más · tocá para expandir'
        : 'Deslizá hacia arriba para ver pedidos';

  const showList = snap === 'half' || snap === 'expanded';

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator
      nestedScrollEnabled
      bounces
    >
      <RiderSheetHint label={expandLabel} onPress={cycleSnap} />

      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <View style={styles.summaryIcon}>
            <MaterialCommunityIcons
              name={
                enModoEsperaComercio
                  ? 'clock-outline'
                  : siguiente?.kind === 'pickup'
                    ? 'store'
                    : 'home-map-marker'
              }
              size={22}
              color={enModoEsperaComercio ? '#d97706' : riderUi.accent}
            />
          </View>
          <View style={styles.summaryText}>
            {enModoEsperaComercio && primaryWaiting ? (
              <>
                <Text style={styles.siguienteTitulo}>
                  {riderAwaitingMerchantPanelTitle(effectiveStatus(primaryWaiting))}
                </Text>
                <Text style={styles.siguienteSub}>
                  {riderAwaitingMerchantPanelBody(
                    effectiveStatus(primaryWaiting),
                    primaryWaiting.business.name
                  )}
                </Text>
                {waitingDeadline ? (
                  <Text style={styles.waitingDeadline}>
                    Tiempo restante del comercio: {formatCountdown(waitingDeadline)}
                  </Text>
                ) : null}
              </>
            ) : (
              <>
                <Text style={styles.siguienteTitulo}>{plan?.siguienteTitulo ?? 'Sin paradas'}</Text>
                {plan?.siguienteSubtitulo ? (
                  <Text style={styles.siguienteSub}>{plan.siguienteSubtitulo}</Text>
                ) : null}
              </>
            )}
          </View>
        </View>

        {enModoEsperaComercio ? (
          <View style={styles.waitingBanner}>
            <MaterialCommunityIcons name="information-outline" size={18} color="#92400e" />
            <Text style={styles.waitingBannerText}>
              {waitingOrders.length === 1
                ? 'Seguí en la app: cuando el comercio actualice el pedido, vas a ver la nueva dirección acá.'
                : `Tenés ${waitingOrders.length} pedidos esperando respuesta del comercio.`}
            </Text>
          </View>
        ) : null}

        {siguiente ? (
          <WhatsAppContactButton
            phone={
              siguiente.businessPhone ??
              pedidosActivos.find((p) => p.business.id === siguiente.businessId)?.business.phone
            }
            message={riderBusinessWhatsAppMessage(siguiente.businessName, siguiente.orderIds)}
            label="Comercio"
          />
        ) : null}

        {navigationActive && navInstruction ? (
          <View style={styles.navActiveBox}>
            <View style={styles.navActiveDistanceCol}>
              <Text style={styles.navActiveDistance}>
                {navInstruction.distanceToManeuverLabel}
              </Text>
            </View>
            <View style={styles.navActiveText}>
              <Text style={styles.navActiveManeuver} numberOfLines={2}>
                {navInstruction.maneuverLine}
              </Text>
              {navInstruction.thenLine ? (
                <Text style={styles.navActiveThen} numberOfLines={1}>
                  Luego · {navInstruction.thenLine}
                </Text>
              ) : null}
              <Text style={styles.navActiveMeta}>
                {navInstruction.durationLabel} · {navInstruction.distanceLabel} total
              </Text>
            </View>
          </View>
        ) : navInstruction && !navigationActive ? (
          <Text style={styles.previewMeta}>
            {navInstruction.distanceLabel} · {navInstruction.durationLabel} hasta la parada
          </Text>
        ) : null}

        <View style={styles.statsRow}>
          <View style={styles.statChip}>
            <Text style={styles.statValue}>{pedidosActivos.length}</Text>
            <Text style={styles.statLabel}>activos</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statChip}>
            <Text style={styles.statValue}>{pendientes.length}</Text>
            <Text style={styles.statLabel}>en espera</Text>
          </View>
        </View>

        {canNavigate && !navigationActive && !enModoEsperaComercio ? (
          <TouchableOpacity style={styles.startNavBtn} onPress={onStartNavigation}>
            <MaterialCommunityIcons name="navigation" size={20} color="#fff" />
            <Text style={styles.startNavText}>Iniciar navegación</Text>
          </TouchableOpacity>
        ) : null}

        {navigationActive ? (
          <TouchableOpacity style={styles.overviewBtn} onPress={onEndNavigation}>
            <MaterialCommunityIcons name="map-outline" size={18} color={riderUi.accent} />
            <Text style={styles.overviewBtnText}>Ver ruta completa</Text>
          </TouchableOpacity>
        ) : null}

        {ctaLabel && inRange ? (
          <TouchableOpacity style={styles.ctaPrimary} onPress={handlePrimaryCta}>
            <Text style={styles.ctaPrimaryText}>{ctaLabel}</Text>
          </TouchableOpacity>
        ) : ctaLabel ? (
          <View style={styles.acercateBox}>
            <MaterialCommunityIcons name="map-marker-radius" size={16} color={riderUi.inkMuted} />
            <Text style={styles.acercate}>Acercate a la parada para habilitar la acción</Text>
          </View>
        ) : null}
      </View>

      {snap === 'collapsed' && pedidosActivos.length > 0 ? (
        <View style={styles.collapsedIncidents}>
          {pedidosActivos
            .filter((p) => canReportIncident(effectiveStatus(p)))
            .map((p) => (
              <IncidentLink
                key={p.id}
                pedidoId={p.id}
                label={`Reportar incidencia · pedido #${p.id}`}
                onIncidencia={onIncidencia}
              />
            ))}
        </View>
      ) : null}

      {showList && (
        <>
          <SheetSectionTitle
            icon="truck-fast"
            title="Pedidos activos"
            count={pedidosActivos.length}
          />
          {pedidosActivos.map((p) => {
            const stop = plan ? stopForPedido(plan, p) : null;
            const canAct = stop && isWithinStopRadius(repartidorLocation, stop);
            const isNext = plan?.siguienteParada?.orderIds.includes(p.id) ?? false;
            return (
              <View key={p.id} style={[styles.card, isNext && styles.cardNext]}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>#{p.id}</Text>
                  <Text style={styles.cardBusiness} numberOfLines={1}>
                    {p.business.name}
                  </Text>
                  <View
                    style={[styles.badge, { backgroundColor: getEstadoColor(p.status) }]}
                  >
                    <Text style={styles.badgeText}>{getEstadoTexto(p.status)}</Text>
                  </View>
                </View>
                <Text style={styles.cardAddr} numberOfLines={2}>
                  {p.destination_address}
                </Text>
                <Text style={styles.cardAmount}>${pedidoAmount(p).toFixed(2)}</Text>
                <WhatsAppContactButton
                  phone={p.business.phone}
                  message={riderBusinessWhatsAppMessage(p.business.name, [p.id])}
                  label="Comercio"
                  compact
                />
                {canAct && p.status === OrderStatus.ASSIGNED && (
                  <TouchableOpacity
                    style={styles.ctaSmall}
                    onPress={() => onRetirarEnComercio(p.business.id, [p.id])}
                  >
                    <Text style={styles.ctaSmallText}>Retiré #{p.id}</Text>
                  </TouchableOpacity>
                )}
                {canAct && p.status === OrderStatus.IN_TRAVEL && (
                  <TouchableOpacity style={styles.ctaSmall} onPress={() => onEntregar(p.id)}>
                    <Text style={styles.ctaSmallText}>Entregué #{p.id}</Text>
                  </TouchableOpacity>
                )}
                {canReportIncident(effectiveStatus(p)) ? (
                  <IncidentLink pedidoId={p.id} onIncidencia={onIncidencia} />
                ) : null}
                {isRiderWaitingOnMerchantStatus(effectiveStatus(p)) ? (
                  <Text style={styles.waitingCardHint}>
                    {riderAwaitingMerchantPanelBody(effectiveStatus(p), p.business.name)}
                  </Text>
                ) : null}
              </View>
            );
          })}

          {pendientes.length > 0 && (
            <>
              <SheetSectionTitle
                icon="timer-sand"
                title="En espera"
                count={pendientes.length}
              />
              <Text style={styles.pendingHint}>
                Solo lectura. Asignación automática en turno.
              </Text>
              {pendientes.map((p) => (
                <View key={p.id} style={styles.pendingCard}>
                  <View style={styles.pendingIcon}>
                    <MaterialCommunityIcons
                      name="package-variant"
                      size={16}
                      color={riderUi.inkMuted}
                    />
                  </View>
                  <View style={styles.pendingMain}>
                    <Text style={styles.pendingTitle}>Pedido #{p.id}</Text>
                    <Text style={styles.pendingSub} numberOfLines={1}>
                      {p.destination_address || 'Sin dirección'}
                    </Text>
                  </View>
                </View>
              ))}
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 28 },
  summaryCard: {
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...riderUi.shadow,
  },
  summaryTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  summaryIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: riderUi.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryText: { flex: 1 },
  siguienteTitulo: { fontSize: 17, fontWeight: '800', color: riderUi.ink },
  siguienteSub: { fontSize: 13, color: riderUi.inkMuted, marginTop: 4, lineHeight: 18 },
  waitingDeadline: {
    fontSize: 12,
    fontWeight: '700',
    color: '#b45309',
    marginTop: 8,
  },
  waitingBanner: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fcd34d',
    backgroundColor: '#fffbeb',
    padding: 12,
  },
  waitingBannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: '#92400e',
    fontWeight: '600',
  },
  waitingCardHint: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 17,
    color: '#92400e',
    fontWeight: '600',
  },
  previewMeta: {
    fontSize: 13,
    color: riderUi.ink,
    marginTop: 10,
    fontWeight: '600',
  },
  navActiveBox: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: riderUi.sidebar,
    borderWidth: 1,
    borderColor: riderUi.sidebar,
  },
  navActiveDistanceCol: { justifyContent: 'center', minWidth: 56 },
  navActiveDistance: {
    fontSize: 20,
    fontWeight: '900',
    color: '#fff',
  },
  navActiveText: { flex: 1, justifyContent: 'center' },
  navActiveManeuver: { fontSize: 15, fontWeight: '800', color: '#f8fafc', lineHeight: 20 },
  navActiveThen: { fontSize: 12, color: riderUi.sidebarMuted, marginTop: 4, fontWeight: '600' },
  navActiveMeta: { fontSize: 11, color: riderUi.sidebarMuted, marginTop: 6 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  statChip: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 18, fontWeight: '800', color: riderUi.ink },
  statLabel: { fontSize: 11, color: riderUi.inkMuted, marginTop: 2 },
  statDivider: { width: 1, height: 28, backgroundColor: '#e2e8f0' },
  startNavBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: riderUi.accent,
    paddingVertical: 14,
    borderRadius: riderUi.radiusSm,
  },
  startNavText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  overviewBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: riderUi.radiusSm,
    borderWidth: 1,
    borderColor: riderUi.accentBorder,
    backgroundColor: riderUi.accentSoft,
  },
  overviewBtnText: { color: riderUi.accent, fontWeight: '700', fontSize: 14 },
  ctaPrimary: {
    marginTop: 12,
    backgroundColor: riderUi.success,
    paddingVertical: 14,
    borderRadius: riderUi.radiusSm,
    alignItems: 'center',
  },
  ctaPrimaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  acercateBox: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  acercate: { fontSize: 13, color: riderUi.inkMuted, flex: 1 },
  pendingHint: { fontSize: 12, color: riderUi.inkSoft, marginBottom: 8, lineHeight: 17 },
  card: {
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radiusSm,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...riderUi.shadow,
  },
  cardNext: {
    borderColor: riderUi.accentBorder,
    backgroundColor: riderUi.accentSoft,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  cardTitle: { fontSize: 14, fontWeight: '800', color: riderUi.ink },
  cardBusiness: { flex: 1, fontSize: 13, fontWeight: '600', color: riderUi.inkMuted },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  cardAddr: { fontSize: 12, color: riderUi.inkMuted, marginTop: 8, lineHeight: 17 },
  cardAmount: { fontSize: 14, fontWeight: '800', color: riderUi.success, marginTop: 6 },
  ctaSmall: {
    marginTop: 10,
    backgroundColor: riderUi.accent,
    paddingVertical: 10,
    borderRadius: riderUi.radiusSm,
    alignItems: 'center',
  },
  ctaSmallText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  collapsedIncidents: {
    marginTop: 10,
    marginBottom: 4,
    gap: 6,
  },
  incidenciaTouch: { marginTop: 8, alignSelf: 'flex-start' },
  incidenciaLink: { fontSize: 12, color: riderUi.danger, fontWeight: '700' },
  pendingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radiusSm,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  pendingIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingMain: { flex: 1 },
  pendingTitle: { fontWeight: '700', fontSize: 13, color: riderUi.ink },
  pendingSub: { fontSize: 12, color: riderUi.inkMuted, marginTop: 2 },
});
