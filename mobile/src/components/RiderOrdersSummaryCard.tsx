import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import OpacityPressable from './OpacityPressable';
import WhatsAppContactButton from './WhatsAppContactButton';
import type { Coordinates } from '../services/geocoding.service';
import type { RiderRoutePlan } from '../utils/rider-route-plan';
import type { RiderNavInstruction } from './RiderMapView';
import { riderUi } from '../theme/rider-ui';
import { riderBusinessWhatsAppMessage } from '../utils/whatsapp';
import { riderAwaitingMerchantPanelBody, riderAwaitingMerchantPanelTitle } from '../constants/incident-codes';
import { isRiderWaitingOnMerchantStatus, type PedidoResponse } from '../types/pedido';
import type { OrderSnapshot } from '../offline/types';

function effectiveStatus(p: PedidoResponse | OrderSnapshot) {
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

type Props = {
  plan: RiderRoutePlan | null;
  pedidosActivos: PedidoResponse[];
  pendientesCount: number;
  repartidorLocation: Coordinates | null;
  navigationActive: boolean;
  navInstruction: RiderNavInstruction | null;
  onStartNavigation: () => void;
  onEndNavigation: () => void;
  onPrimaryCta: () => void;
  ctaLabel: string | null;
  inRange: boolean;
};

export default function RiderOrdersSummaryCard({
  plan,
  pedidosActivos,
  pendientesCount,
  repartidorLocation,
  navigationActive,
  navInstruction,
  onStartNavigation,
  onEndNavigation,
  onPrimaryCta,
  ctaLabel,
  inRange,
}: Props) {
  const siguiente = plan?.siguienteParada ?? null;
  const waitingOrders = pedidosActivos.filter((p) => isRiderWaitingOnMerchantStatus(effectiveStatus(p)));
  const enModoEsperaComercio = waitingOrders.length > 0 && !siguiente;
  const primaryWaiting = waitingOrders[0] ?? null;
  const waitingDeadline =
    primaryWaiting?.address_correction_deadline_at ??
    primaryWaiting?.merchant_remediation_deadline_at ??
    primaryWaiting?.merchant_closed_confirm_deadline_at ??
    null;
  const canNavigate = siguiente != null && repartidorLocation != null;

  return (
    <View style={styles.summaryCard}>
      <View style={styles.summaryTop}>
        <View style={styles.summaryIcon}>
          <MaterialCommunityIcons
            name={enModoEsperaComercio ? 'clock-outline' : siguiente?.kind === 'pickup' ? 'store' : 'home-map-marker'}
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
                {riderAwaitingMerchantPanelBody(effectiveStatus(primaryWaiting), primaryWaiting.business.name)}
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
              {plan?.siguienteSubtitulo ? <Text style={styles.siguienteSub}>{plan.siguienteSubtitulo}</Text> : null}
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
          phone={siguiente.businessPhone ?? pedidosActivos.find((p) => p.business.id === siguiente.businessId)?.business.phone}
          message={riderBusinessWhatsAppMessage(siguiente.businessName, siguiente.orderIds)}
          label="Comercio"
        />
      ) : null}

      {navigationActive && navInstruction ? (
        <View style={styles.navActiveBox}>
          <View style={styles.navActiveDistanceCol}>
            <Text style={styles.navActiveDistance}>{navInstruction.distanceToManeuverLabel}</Text>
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
          <Text style={styles.statValue}>{pendientesCount}</Text>
          <Text style={styles.statLabel}>en espera</Text>
        </View>
      </View>

      {canNavigate && !navigationActive && !enModoEsperaComercio ? (
        <OpacityPressable style={styles.startNavBtn} onPress={onStartNavigation}>
          <MaterialCommunityIcons name="navigation" size={20} color="#fff" />
          <Text style={styles.startNavText}>Iniciar navegación</Text>
        </OpacityPressable>
      ) : null}
      {navigationActive ? (
        <OpacityPressable style={styles.overviewBtn} onPress={onEndNavigation}>
          <MaterialCommunityIcons name="map-outline" size={18} color={riderUi.accent} />
          <Text style={styles.overviewBtnText}>Ver ruta completa</Text>
        </OpacityPressable>
      ) : null}

      {ctaLabel && inRange ? (
        <OpacityPressable style={styles.ctaPrimary} onPress={onPrimaryCta}>
          <Text style={styles.ctaPrimaryText}>{ctaLabel}</Text>
        </OpacityPressable>
      ) : ctaLabel ? (
        <View style={styles.acercateBox}>
          <MaterialCommunityIcons name="map-marker-radius" size={16} color={riderUi.inkMuted} />
          <Text style={styles.acercate}>Acercate a la parada para habilitar la acción</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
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
  waitingDeadline: { fontSize: 12, fontWeight: '700', color: '#b45309', marginTop: 8 },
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
  waitingBannerText: { flex: 1, fontSize: 13, lineHeight: 18, color: '#92400e', fontWeight: '600' },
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
  navActiveDistance: { fontSize: 20, fontWeight: '900', color: '#fff' },
  navActiveText: { flex: 1, justifyContent: 'center' },
  navActiveManeuver: { fontSize: 15, fontWeight: '800', color: '#f8fafc', lineHeight: 20 },
  navActiveThen: { fontSize: 12, color: riderUi.sidebarMuted, marginTop: 4, fontWeight: '600' },
  navActiveMeta: { fontSize: 11, color: riderUi.sidebarMuted, marginTop: 6 },
  previewMeta: { fontSize: 13, color: riderUi.ink, marginTop: 10, fontWeight: '600' },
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
});
