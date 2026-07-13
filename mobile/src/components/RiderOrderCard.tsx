import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { OrderResponse, OrderStatusType } from '../types/order';
import { OrderStatus, orderAmount, isRiderActiveStatus } from '../types/order';
import { riderAwaitingMerchantPanelBody } from '../constants/incident-codes';
import type { OrderSnapshot } from '../offline/types';
import { canReportIncident } from '../offline/status-rank';
import { riderUi } from '../theme/rider-ui';
import WhatsAppContactButton from './WhatsAppContactButton';
import { riderBusinessWhatsAppMessage } from '../utils/whatsapp';

type OrderItem = OrderResponse | OrderSnapshot;

function effectiveStatus(item: OrderItem): OrderStatusType {
  return ('_localStatus' in item && item._localStatus) || item.status;
}

type Props = {
  item: OrderItem;
  borderColor: string;
  estadoColor: string;
  estadoLabel: string;
  onIniciar?: (id: number) => void;
  onCompletar?: (id: number) => void;
  onIncidencia?: (id: number) => void;
  onMarcarDevolucion?: (id: number) => void;
  returningHint?: string | null;
};

export default function RiderOrderCard({
  item,
  borderColor,
  estadoColor,
  estadoLabel,
  onIniciar,
  onCompletar,
  onIncidencia,
  onMarcarDevolucion,
  returningHint,
}: Props) {
  const pendingMutations = '_pendingMutations' in item ? (item._pendingMutations ?? 0) : 0;
  const status = effectiveStatus(item);

  return (
    <View style={[styles.card, { borderColor }]}>
      <View style={styles.header}>
        <View style={styles.headerMain}>
          <Text style={styles.business} numberOfLines={1}>
            {item.business.name}
          </Text>
          <Text style={styles.orderId}>Pedido #{item.id}</Text>
        </View>
        <View style={styles.badges}>
          <WhatsAppContactButton
            phone={item.business.phone}
            message={riderBusinessWhatsAppMessage(item.business.name, [item.id])}
            label="Comercio"
            compact
          />
          {pendingMutations > 0 ? (
            <View style={styles.syncChip}>
              <MaterialCommunityIcons name="cloud-sync-outline" size={12} color="#b45309" />
              <Text style={styles.syncChipText}>Sync pendiente</Text>
            </View>
          ) : null}
          <View style={[styles.estadoBadge, { backgroundColor: estadoColor }]}>
            <Text style={styles.estadoText}>{estadoLabel}</Text>
          </View>
        </View>
      </View>

      {item.description ? (
        <Text style={styles.description} numberOfLines={2}>
          {item.description}
        </Text>
      ) : null}

      <View style={styles.infoRow}>
        <MaterialCommunityIcons name="map-marker-outline" size={16} color={riderUi.inkMuted} />
        <Text style={styles.infoText} numberOfLines={2}>
          {item.destination_address}
        </Text>
      </View>

      {item.notes ? (
        <View style={styles.infoRow}>
          <MaterialCommunityIcons name="account-outline" size={16} color={riderUi.inkMuted} />
          <Text style={styles.infoText} numberOfLines={1}>
            {item.notes}
          </Text>
        </View>
      ) : null}

      <View style={styles.metaRow}>
        <View style={styles.metaItem}>
          <MaterialCommunityIcons name="cash" size={16} color={riderUi.success} />
          <Text style={styles.metaAmount}>${orderAmount(item).toFixed(2)}</Text>
        </View>
      </View>

      {status === OrderStatus.ASSIGNED && onIniciar ? (
        <TouchableOpacity style={styles.primaryBtn} onPress={() => onIniciar(item.id)}>
          <MaterialCommunityIcons name="truck-delivery-outline" size={18} color="#fff" />
          <Text style={styles.primaryBtnText}>Iniciar entrega</Text>
        </TouchableOpacity>
      ) : null}

      {status === OrderStatus.IN_TRAVEL && onCompletar ? (
        <TouchableOpacity style={styles.successBtn} onPress={() => onCompletar(item.id)}>
          <MaterialCommunityIcons name="check-circle-outline" size={18} color="#fff" />
          <Text style={styles.primaryBtnText}>Marcar como entregado</Text>
        </TouchableOpacity>
      ) : null}

      {returningHint ? (
        <Text style={styles.returnHint}>{returningHint}</Text>
      ) : null}

      {status === OrderStatus.RETURNING && onMarcarDevolucion ? (
        <TouchableOpacity style={styles.primaryBtn} onPress={() => onMarcarDevolucion(item.id)}>
          <MaterialCommunityIcons name="store-outline" size={18} color="#fff" />
          <Text style={styles.primaryBtnText}>Llegué al comercio con la devolución</Text>
        </TouchableOpacity>
      ) : null}

      {(status === OrderStatus.AWAITING_ADDRESS_FIX ||
        status === OrderStatus.AWAITING_MERCHANT_REMEDIATION ||
        status === OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM) ? (
        <View style={styles.waitPanel}>
          <MaterialCommunityIcons
            name={
              status === OrderStatus.AWAITING_ADDRESS_FIX
                ? 'map-marker-alert-outline'
                : 'store-clock-outline'
            }
            size={18}
            color="#92400e"
          />
          <Text style={styles.waitHint}>
            {riderAwaitingMerchantPanelBody(status, item.business.name)}
          </Text>
        </View>
      ) : null}

      {canReportIncident(status) && onIncidencia ? (
        <Pressable
          style={styles.linkBtn}
          onPress={() => onIncidencia(item.id)}
          hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
        >
          <Text style={styles.linkBtnText}>Reportar incidencia</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1.5,
    ...riderUi.shadow,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  headerMain: { flex: 1, minWidth: 0 },
  business: { fontSize: 16, fontWeight: '800', color: riderUi.ink },
  orderId: { fontSize: 12, color: riderUi.inkMuted, marginTop: 2 },
  badges: { alignItems: 'flex-end', gap: 6, maxWidth: 148 },
  syncChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fcd34d',
  },
  syncChipText: { fontSize: 10, fontWeight: '700', color: '#92400e' },
  estadoBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  estadoText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  description: {
    fontSize: 14,
    color: riderUi.ink,
    lineHeight: 20,
    marginBottom: 10,
  },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 8 },
  infoText: { flex: 1, fontSize: 13, color: riderUi.inkMuted, lineHeight: 18 },
  metaRow: { flexDirection: 'row', marginBottom: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaAmount: { fontSize: 15, fontWeight: '800', color: riderUi.success },
  primaryBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: riderUi.accent,
    paddingVertical: 12,
    borderRadius: riderUi.radiusSm,
  },
  successBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: riderUi.success,
    paddingVertical: 12,
    borderRadius: riderUi.radiusSm,
  },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  returnHint: {
    marginTop: 8,
    fontSize: 13,
    color: '#9a3412',
    lineHeight: 18,
    backgroundColor: '#ffedd5',
    padding: 10,
    borderRadius: riderUi.radiusSm,
  },
  waitHint: {
    flex: 1,
    fontSize: 13,
    color: '#92400e',
    lineHeight: 18,
    fontWeight: '600',
  },
  waitPanel: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#fffbeb',
    padding: 10,
    borderRadius: riderUi.radiusSm,
    borderWidth: 1,
    borderColor: '#fcd34d',
  },
  linkBtn: { marginTop: 8, alignItems: 'center', paddingVertical: 6 },
  linkBtnText: { fontSize: 13, color: riderUi.danger, fontWeight: '700' },
});
