import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { PedidoResponse } from '../types/pedido';
import { OrderStatus, pedidoAmount } from '../types/pedido';
import type { Coordinates } from '../services/geocoding.service';
import {
  isWithinStopRadius,
  stopForPedido,
  type RiderRoutePlan,
} from '../utils/rider-route-plan';
import type { RiderNavInstruction } from './RiderMapView';
import type { SheetSnap } from './RiderDraggableSheet';
import { riderUi } from '../theme/rider-ui';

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

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator
      nestedScrollEnabled
      bounces
    >
      <TouchableOpacity onPress={cycleSnap} activeOpacity={0.7}>
        <Text style={styles.expandHint}>{expandLabel}</Text>
      </TouchableOpacity>

      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <View style={styles.summaryIcon}>
            <MaterialCommunityIcons
              name={siguiente?.kind === 'pickup' ? 'store' : 'home-map-marker'}
              size={22}
              color={riderUi.accent}
            />
          </View>
          <View style={styles.summaryText}>
            <Text style={styles.siguienteTitulo}>{plan?.siguienteTitulo ?? 'Sin paradas'}</Text>
            {plan?.siguienteSubtitulo ? (
              <Text style={styles.siguienteSub}>{plan.siguienteSubtitulo}</Text>
            ) : null}
          </View>
        </View>

        {navigationActive && navInstruction ? (
          <View style={styles.navActiveBox}>
            <MaterialCommunityIcons name="navigation-variant" size={18} color={riderUi.accent} />
            <View style={styles.navActiveText}>
              <Text style={styles.navActiveInstruction} numberOfLines={2}>
                {navInstruction.instruction}
              </Text>
              <Text style={styles.navActiveMeta}>
                {navInstruction.distanceLabel} · {navInstruction.durationLabel}
              </Text>
            </View>
          </View>
        ) : navInstruction && !navigationActive ? (
          <Text style={styles.previewMeta}>
            {navInstruction.distanceLabel} · {navInstruction.durationLabel} hasta la parada
          </Text>
        ) : null}

        <Text style={styles.count}>
          {pedidosActivos.length} activos · {pendientes.length} en espera
        </Text>

        {canNavigate && !navigationActive ? (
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
          <Text style={styles.acercate}>
            Acercate a la parada para habilitar la acción
          </Text>
        ) : null}
      </View>

      {(snap === 'half' || snap === 'expanded') && (
        <>
          <Text style={styles.sectionTitle}>Activos</Text>
          {pedidosActivos.map((p) => {
            const stop = plan ? stopForPedido(plan, p) : null;
            const canAct = stop && isWithinStopRadius(repartidorLocation, stop);
            const isNext =
              plan?.siguienteParada?.orderIds.includes(p.id) ?? false;
            return (
              <View
                key={p.id}
                style={[styles.card, isNext && styles.cardNext]}
              >
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>#{p.id} · {p.business.name}</Text>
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
                {canAct && p.status === OrderStatus.ASSIGNED && (
                  <TouchableOpacity
                    style={styles.ctaSmall}
                    onPress={() => onRetirarEnComercio(p.business.id, [p.id])}
                  >
                    <Text style={styles.ctaSmallText}>Retiré #{p.id}</Text>
                  </TouchableOpacity>
                )}
                {canAct && p.status === OrderStatus.IN_TRAVEL && (
                  <TouchableOpacity
                    style={styles.ctaSmall}
                    onPress={() => onEntregar(p.id)}
                  >
                    <Text style={styles.ctaSmallText}>Entregué #{p.id}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => onIncidencia(p.id)}>
                  <Text style={styles.incidenciaLink}>Reportar incidencia</Text>
                </TouchableOpacity>
              </View>
            );
          })}

          {pendientes.length > 0 && (
            <>
              <Text style={[styles.sectionTitle, { marginTop: 12 }]}>En espera</Text>
              <Text style={styles.pendingHint}>
                Solo lectura. Asignación automática en turno.
              </Text>
              {pendientes.map((p) => (
                <View key={p.id} style={styles.pendingCard}>
                  <Text style={styles.pendingTitle}>#{p.id}</Text>
                  <Text style={styles.pendingSub} numberOfLines={1}>
                    {p.destination_address || 'Sin dirección'}
                  </Text>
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
  scrollContent: { paddingBottom: 24, paddingHorizontal: 4 },
  expandHint: {
    fontSize: 12,
    color: riderUi.accent,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 10,
  },
  summaryCard: {
    backgroundColor: riderUi.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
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
  previewMeta: {
    fontSize: 13,
    color: riderUi.ink,
    marginTop: 10,
    fontWeight: '600',
  },
  navActiveBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: riderUi.accentSoft,
    borderWidth: 1,
    borderColor: riderUi.accentBorder,
  },
  navActiveText: { flex: 1 },
  navActiveInstruction: { fontSize: 14, fontWeight: '700', color: riderUi.ink, lineHeight: 20 },
  navActiveMeta: { fontSize: 12, color: riderUi.inkMuted, marginTop: 4 },
  count: { fontSize: 12, color: riderUi.inkSoft, marginTop: 10 },
  startNavBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: riderUi.accent,
    paddingVertical: 14,
    borderRadius: 12,
  },
  startNavText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  overviewBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: riderUi.accentBorder,
    backgroundColor: riderUi.accentSoft,
  },
  overviewBtnText: { color: riderUi.accent, fontWeight: '700', fontSize: 14 },
  ctaPrimary: {
    marginTop: 12,
    backgroundColor: riderUi.success,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  ctaPrimaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  acercate: {
    marginTop: 12,
    fontSize: 13,
    color: riderUi.inkMuted,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: riderUi.inkMuted, marginBottom: 8 },
  card: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardNext: {
    borderColor: riderUi.accentBorder,
    backgroundColor: riderUi.accentSoft,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 14, fontWeight: '700', flex: 1, color: riderUi.ink },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  cardAddr: { fontSize: 12, color: riderUi.inkMuted, marginTop: 4 },
  cardAmount: { fontSize: 13, fontWeight: '700', color: riderUi.success, marginTop: 4 },
  ctaSmall: {
    marginTop: 8,
    backgroundColor: riderUi.accent,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  ctaSmallText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  incidenciaLink: { marginTop: 8, fontSize: 12, color: riderUi.danger, fontWeight: '600' },
  pendingHint: { fontSize: 11, color: riderUi.inkSoft, marginBottom: 8 },
  pendingCard: {
    padding: 10,
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  pendingTitle: { fontWeight: '700', fontSize: 12, color: riderUi.ink },
  pendingSub: { fontSize: 11, color: riderUi.inkMuted },
});
