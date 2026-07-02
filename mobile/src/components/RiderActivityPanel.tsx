import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { CashSettlementRecord } from '../services/payment.service';
import type { PedidoResponse } from '../types/pedido';
import { riderUi } from '../theme/rider-ui';

type Props = {
  settlements: CashSettlementRecord[];
  historial: PedidoResponse[];
  historialExpanded: boolean;
  onToggleHistorial: () => void;
  formatPedidoAmount: (p: PedidoResponse) => number;
  /** Sin márgenes externos (p. ej. dentro del sheet del mapa) */
  embedded?: boolean;
};

function settlementStatusLabel(status: string): string {
  if (status === 'PENDING') return 'Pendiente';
  if (status === 'CONFIRMED') return 'Confirmada';
  if (status === 'REJECTED') return 'Rechazada';
  return status;
}

function settlementTone(status: string): 'pending' | 'confirmed' | 'rejected' {
  if (status === 'CONFIRMED') return 'confirmed';
  if (status === 'REJECTED') return 'rejected';
  return 'pending';
}

export default function RiderActivityPanel({
  settlements,
  historial,
  historialExpanded,
  onToggleHistorial,
  formatPedidoAmount,
  embedded = false,
}: Props) {
  if (settlements.length === 0 && historial.length === 0 && !historialExpanded) {
    return null;
  }

  return (
    <View style={[styles.wrap, embedded && styles.wrapEmbedded]}>
      {settlements.length > 0 ? (
        <View style={styles.block}>
          <View style={styles.blockHeader}>
            <MaterialCommunityIcons name="cash-multiple" size={20} color={riderUi.accent} />
            <Text style={styles.blockTitle}>Mis rendiciones</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{settlements.length}</Text>
            </View>
          </View>
          {settlements.slice(0, 5).map((s) => {
            const tone = settlementTone(s.status);
            return (
              <View key={s.id} style={styles.row}>
                <View style={styles.rowMain}>
                  <Text style={styles.rowAmount}>${Number(s.amount).toFixed(2)}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {s.business_name ?? 'Comercio'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    tone === 'confirmed' && styles.statusConfirmed,
                    tone === 'rejected' && styles.statusRejected,
                    tone === 'pending' && styles.statusPending,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      tone === 'confirmed' && styles.statusTextConfirmed,
                      tone === 'rejected' && styles.statusTextRejected,
                      tone === 'pending' && styles.statusTextPending,
                    ]}
                  >
                    {settlementStatusLabel(s.status)}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={styles.block}>
        <OpacityPressable style={styles.blockHeader} onPress={onToggleHistorial} activeOpacity={0.8}>
          <MaterialCommunityIcons name="package-variant-closed" size={20} color={riderUi.accent} />
          <Text style={styles.blockTitle}>Entregas recientes</Text>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>
              {historial.length > 0 ? historial.length : '…'}
            </Text>
          </View>
          <MaterialCommunityIcons
            name={historialExpanded ? 'chevron-up' : 'chevron-down'}
            size={22}
            color={riderUi.inkSoft}
          />
        </OpacityPressable>

        {historialExpanded ? (
          historial.length === 0 ? (
            <Text style={styles.emptyHint}>Todavía no hay entregas registradas.</Text>
          ) : (
            historial.map((p) => (
              <View key={p.id} style={styles.deliveryRow}>
                <View style={styles.deliveryIcon}>
                  <MaterialCommunityIcons name="check-circle" size={16} color={riderUi.success} />
                </View>
                <View style={styles.rowMain}>
                  <Text style={styles.rowAmount}>Pedido #{p.id}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {p.business.name}
                  </Text>
                </View>
                <Text style={styles.deliveryAmount}>${formatPedidoAmount(p).toFixed(2)}</Text>
              </View>
            ))
          )
        ) : (
          <Text style={styles.collapsedHint}>Tocá para ver el detalle de tus últimas entregas.</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 16, marginTop: 14, gap: 10 },
  wrapEmbedded: { marginHorizontal: 0, marginTop: 0, marginBottom: 12 },
  block: {
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...riderUi.shadow,
  },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  blockTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: riderUi.ink },
  countBadge: {
    backgroundColor: riderUi.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countBadgeText: { fontSize: 11, fontWeight: '800', color: riderUi.accent },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    gap: 10,
  },
  rowMain: { flex: 1 },
  rowAmount: { fontSize: 15, fontWeight: '700', color: riderUi.ink },
  rowSub: { fontSize: 12, color: riderUi.inkMuted, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusPending: { backgroundColor: '#fef3c7' },
  statusConfirmed: { backgroundColor: '#d1fae5' },
  statusRejected: { backgroundColor: '#fee2e2' },
  statusText: { fontSize: 11, fontWeight: '800' },
  statusTextPending: { color: '#b45309' },
  statusTextConfirmed: { color: riderUi.success },
  statusTextRejected: { color: riderUi.danger },
  deliveryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  deliveryIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#ecfdf5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deliveryAmount: { fontSize: 14, fontWeight: '800', color: riderUi.success },
  emptyHint: { fontSize: 13, color: riderUi.inkMuted, fontStyle: 'italic' },
  collapsedHint: { fontSize: 12, color: riderUi.inkSoft, lineHeight: 17 },
});
