import React from 'react';
import { View, Text, StyleSheet, ScrollView, FlatList, type ListRenderItem } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { OrderSnapshot } from '../offline';
import type { SheetSnap } from './RiderDraggableSheet';
import RiderSheetHint from './RiderSheetHint';
import { riderUi } from '../theme/rider-ui';

type Props = {
  snap: SheetSnap;
  cycleSnap: () => void;
  homeBlocks: React.ReactNode;
  quickLinks: React.ReactNode;
  pedidosActivos: OrderSnapshot[];
  renderPedido: ListRenderItem<OrderSnapshot>;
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
      <RiderSheetHint label={expandLabel} onPress={cycleSnap} />

      {snap === 'collapsed' ? (
        <View style={styles.collapsedCard}>
          <View style={styles.collapsedIcon}>
            <MaterialCommunityIcons name="home-outline" size={22} color={riderUi.accent} />
          </View>
          <View style={styles.collapsedText}>
            <Text style={styles.collapsedTitle}>Inicio</Text>
            <Text style={styles.collapsedSub}>
              {pedidosActivos.length}{' '}
              {pedidosActivos.length === 1 ? 'pedido activo' : 'pedidos activos'}
            </Text>
          </View>
          <MaterialCommunityIcons name="chevron-up" size={22} color={riderUi.inkSoft} />
        </View>
      ) : null}

      {(snap === 'half' || snap === 'expanded') && (
        <>
          <View style={styles.homeSection}>{homeBlocks}</View>
          {quickLinks}
          <View style={styles.ordersHeader}>
            <View style={styles.ordersHeaderLeft}>
              <MaterialCommunityIcons name="truck-fast" size={20} color={riderUi.accent} />
              <Text style={styles.ordersTitle}>Pedidos activos</Text>
              {pedidosActivos.length > 0 ? (
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{pedidosActivos.length}</Text>
                </View>
              ) : null}
            </View>
            <OpacityPressable style={styles.refreshButton} onPress={onRefresh}>
              <MaterialCommunityIcons name="refresh" size={18} color={riderUi.accent} />
              <Text style={styles.refreshText}>Actualizar</Text>
            </OpacityPressable>
          </View>
          {pedidosActivos.length === 0 ? (
            <Text style={styles.emptyOrders}>No tenés pedidos activos en este momento.</Text>
          ) : (
            <FlatList
              data={pedidosActivos}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderPedido}
              scrollEnabled={false}
            />
          )}
          {listExtras}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  collapsedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...riderUi.shadow,
  },
  collapsedIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: riderUi.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collapsedText: { flex: 1 },
  collapsedTitle: { fontSize: 17, fontWeight: '800', color: riderUi.ink },
  collapsedSub: { fontSize: 13, color: riderUi.inkMuted, marginTop: 2 },
  homeSection: { marginBottom: 4 },
  ordersHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    marginTop: 4,
  },
  ordersHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  ordersTitle: { fontSize: 16, fontWeight: '800', color: riderUi.ink },
  countBadge: {
    backgroundColor: riderUi.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countBadgeText: { fontSize: 11, fontWeight: '800', color: riderUi.accent },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: riderUi.accentSoft,
  },
  refreshText: { fontSize: 13, color: riderUi.accent, fontWeight: '700' },
  emptyOrders: {
    fontSize: 13,
    color: riderUi.inkMuted,
    fontStyle: 'italic',
    marginBottom: 12,
    lineHeight: 18,
  },
});
