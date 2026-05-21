import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import type { PedidoResponse } from '../types/pedido';
import type { SheetSnap } from './RiderDraggableSheet';

type Props = {
  snap: SheetSnap;
  cycleSnap: () => void;
  homeBlocks: React.ReactNode;
  quickLinks: React.ReactNode;
  pedidosActivos: PedidoResponse[];
  renderPedido: (item: PedidoResponse) => React.ReactNode;
  listExtras: React.ReactNode;
  onRefresh: () => void;
};

export default function RiderInicioPanel({
  snap,
  cycleSnap,
  homeBlocks,
  quickLinks,
  pedidosActivos,
  renderPedido,
  listExtras,
  onRefresh,
}: Props) {
  const expandLabel =
    snap === 'expanded'
      ? 'Deslizá hacia abajo para achicar'
      : snap === 'half'
        ? 'Deslizá para ver más contenido'
        : 'Deslizá hacia arriba para ver inicio completo';

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator
      nestedScrollEnabled
    >
      <TouchableOpacity onPress={cycleSnap} activeOpacity={0.7}>
        <Text style={styles.expandHint}>{expandLabel}</Text>
      </TouchableOpacity>

      {snap === 'collapsed' ? (
        <View style={styles.collapsedSummary}>
          <Text style={styles.collapsedTitle}>Inicio</Text>
          <Text style={styles.collapsedSub}>
            {pedidosActivos.length}{' '}
            {pedidosActivos.length === 1 ? 'pedido activo' : 'pedidos activos'}
          </Text>
        </View>
      ) : null}

      {(snap === 'half' || snap === 'expanded') && (
        <>
          {homeBlocks}
          {quickLinks}
          <View style={styles.ordersHeader}>
            <Text style={styles.ordersTitle}>Pedidos activos</Text>
            <TouchableOpacity style={styles.refreshButton} onPress={onRefresh}>
              <Text style={styles.refreshText}>Refrescar</Text>
            </TouchableOpacity>
          </View>
          {pedidosActivos.map((item) => (
            <View key={item.id}>{renderPedido(item)}</View>
          ))}
          {listExtras}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  expandHint: {
    fontSize: 12,
    color: '#667eea',
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 10,
  },
  collapsedSummary: {
    paddingVertical: 8,
  },
  collapsedTitle: { fontSize: 17, fontWeight: '700', color: '#374151' },
  collapsedSub: { fontSize: 13, color: '#6b7280', marginTop: 4 },
  ordersHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    marginTop: 8,
  },
  ordersTitle: { fontSize: 18, fontWeight: '700', color: '#2c3e50' },
  refreshButton: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  refreshText: { fontSize: 14, color: '#6b7280' },
});
