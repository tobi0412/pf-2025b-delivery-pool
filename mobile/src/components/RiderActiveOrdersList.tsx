import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import OpacityPressable from './OpacityPressable';
import WhatsAppContactButton from './WhatsAppContactButton';
import type { PedidoResponse, OrderStatusType } from '../types/pedido';
import { OrderStatus, pedidoAmount, isRiderWaitingOnMerchantStatus } from '../types/pedido';
import type { OrderSnapshot } from '../offline/types';
import { canReportIncident } from '../offline/status-rank';
import { riderAwaitingMerchantPanelBody } from '../constants/incident-codes';
import type { Coordinates } from '../services/geocoding.service';
import { isWithinStopRadius, stopForPedido, type RiderRoutePlan } from '../utils/rider-route-plan';
import { riderUi } from '../theme/rider-ui';
import { riderBusinessWhatsAppMessage } from '../utils/whatsapp';

function effectiveStatus(p: PedidoResponse | OrderSnapshot): OrderStatusType {
  return ('_localStatus' in p && p._localStatus) || p.status;
}

function IncidentLink({
  pedidoId,
  onIncidencia,
}: {
  pedidoId: number;
  onIncidencia: (pedidoId: number) => void;
}) {
  return (
    <Pressable
      onPress={() => onIncidencia(pedidoId)}
      style={styles.incidenciaTouch}
      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
    >
      <Text style={styles.incidenciaLink}>Reportar incidencia</Text>
    </Pressable>
  );
}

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
    <View style={styles.sectionHeader}>
      <MaterialCommunityIcons name={icon} size={18} color={riderUi.accent} />
      <Text style={styles.sectionTitle}>{title}</Text>
      {count != null && count > 0 ? (
        <View style={styles.sectionBadge}>
          <Text style={styles.sectionBadgeText}>{count}</Text>
        </View>
      ) : null}
    </View>
  );
}

type Props = {
  plan: RiderRoutePlan | null;
  pedidosActivos: PedidoResponse[];
  pendientes: PedidoResponse[];
  repartidorLocation: Coordinates | null;
  showList: boolean;
  onRetirarEnComercio: (businessId: number, orderIds: number[]) => void;
  onEntregar: (pedidoId: number) => void;
  onIncidencia: (pedidoId: number) => void;
  getEstadoColor: (estado: string) => string;
  getEstadoTexto: (estado: string) => string;
};

export default function RiderActiveOrdersList({
  plan,
  pedidosActivos,
  pendientes,
  repartidorLocation,
  showList,
  onRetirarEnComercio,
  onEntregar,
  onIncidencia,
  getEstadoColor,
  getEstadoTexto,
}: Props) {
  if (!showList) return null;

  return (
    <>
      <SheetSectionTitle icon="truck-fast" title="Pedidos activos" count={pedidosActivos.length} />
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
              <View style={[styles.badge, { backgroundColor: getEstadoColor(p.status) }]}>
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
            {canAct && p.status === OrderStatus.ASSIGNED ? (
              <OpacityPressable
                style={styles.ctaSmall}
                onPress={() => onRetirarEnComercio(p.business.id, [p.id])}
              >
                <Text style={styles.ctaSmallText}>Retiré #{p.id}</Text>
              </OpacityPressable>
            ) : null}
            {canAct && p.status === OrderStatus.IN_TRAVEL ? (
              <OpacityPressable style={styles.ctaSmall} onPress={() => onEntregar(p.id)}>
                <Text style={styles.ctaSmallText}>Entregué #{p.id}</Text>
              </OpacityPressable>
            ) : null}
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

      {pendientes.length > 0 ? (
        <>
          <SheetSectionTitle icon="timer-sand" title="En espera" count={pendientes.length} />
          <Text style={styles.pendingHint}>Solo lectura. Asignación automática en turno.</Text>
          {pendientes.map((p) => (
            <View key={p.id} style={styles.pendingCard}>
              <View style={styles.pendingIcon}>
                <MaterialCommunityIcons name="package-variant" size={16} color={riderUi.inkMuted} />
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
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, marginBottom: 10 },
  sectionTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: riderUi.ink },
  sectionBadge: {
    backgroundColor: riderUi.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  sectionBadgeText: { fontSize: 11, fontWeight: '800', color: riderUi.accent },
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
  cardNext: { borderColor: riderUi.accentBorder, backgroundColor: riderUi.accentSoft },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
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
  incidenciaTouch: { marginTop: 8, alignSelf: 'flex-start' },
  incidenciaLink: { fontSize: 12, color: riderUi.danger, fontWeight: '700' },
  waitingCardHint: { marginTop: 8, fontSize: 12, lineHeight: 17, color: '#92400e', fontWeight: '600' },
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
