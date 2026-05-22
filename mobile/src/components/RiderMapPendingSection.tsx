import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { PedidoResponse } from '../types/pedido';
import { riderUi } from '../theme/rider-ui';

type Props = {
  pendientes: PedidoResponse[];
};

export default function RiderMapPendingSection({ pendientes }: Props) {
  if (pendientes.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <MaterialCommunityIcons name="timer-sand" size={20} color={riderUi.accent} />
        <Text style={styles.title}>En preparación en el pool</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{pendientes.length}</Text>
        </View>
      </View>
      <Text style={styles.hint}>
        Solo lectura. El sistema asigna automáticamente cuando hagas check-in en tu turno.
      </Text>
      {pendientes.map((p) => (
        <View key={p.id} style={styles.row}>
          <View style={styles.rowIcon}>
            <MaterialCommunityIcons name="package-variant" size={16} color={riderUi.inkMuted} />
          </View>
          <View style={styles.rowMain}>
            <Text style={styles.rowTitle}>Pedido #{p.id}</Text>
            <Text style={styles.rowSub} numberOfLines={1}>
              {p.destination_address || 'Sin dirección'}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...riderUi.shadow,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  title: { flex: 1, fontSize: 15, fontWeight: '800', color: riderUi.ink },
  badge: {
    backgroundColor: riderUi.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgeText: { fontSize: 11, fontWeight: '800', color: riderUi.accent },
  hint: { fontSize: 12, color: riderUi.inkMuted, lineHeight: 17, marginBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowMain: { flex: 1 },
  rowTitle: { fontSize: 14, fontWeight: '700', color: riderUi.ink },
  rowSub: { fontSize: 12, color: riderUi.inkMuted, marginTop: 2 },
});
