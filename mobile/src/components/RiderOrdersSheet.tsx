import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import type { PedidoResponse } from '../types/pedido';
import { OrderStatus, pedidoAmount } from '../types/pedido';
import type { Coordinates } from '../services/geocoding.service';
import { routeService } from '../services/route.service';
import {
  isWithinStopRadius,
  stopForPedido,
  type RiderRoutePlan,
} from '../utils/rider-route-plan';
import type { SheetSnap } from './RiderDraggableSheet';

type Props = {
  plan: RiderRoutePlan | null;
  pedidosActivos: PedidoResponse[];
  pendientes: PedidoResponse[];
  repartidorLocation: Coordinates | null;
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
  onRetirarEnComercio,
  onEntregar,
  onIncidencia,
  getEstadoColor,
  getEstadoTexto,
  cycleSnap,
  snap,
}: Props) {
  const [legHint, setLegHint] = useState('');

  useEffect(() => {
    const stop = plan?.siguienteParada;
    if (!stop || !repartidorLocation) {
      setLegHint('');
      return;
    }
    let cancelled = false;
    void routeService
      .calculateRoute(repartidorLocation, stop.coordinates)
      .then((r) => {
        if (!cancelled) {
          setLegHint(
            `${routeService.formatDistance(r.distance)} · ${routeService.formatDuration(r.duration)}`,
          );
        }
      })
      .catch(() => {
        if (!cancelled) setLegHint('');
      });
    return () => {
      cancelled = true;
    };
  }, [plan?.siguienteParada?.key, repartidorLocation]);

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

      <View style={styles.summary}>
        <Text style={styles.siguienteTitulo}>{plan?.siguienteTitulo ?? 'Sin paradas'}</Text>
        {plan?.siguienteSubtitulo ? (
          <Text style={styles.siguienteSub}>{plan.siguienteSubtitulo}</Text>
        ) : null}
        {legHint ? <Text style={styles.legHint}>{legHint}</Text> : null}
        <Text style={styles.count}>
          {pedidosActivos.length} activos · {pendientes.length} en espera
        </Text>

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
            return (
              <View key={p.id} style={styles.card}>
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
  scrollContent: { paddingBottom: 24 },
  expandHint: {
    fontSize: 12,
    color: '#667eea',
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 8,
  },
  summary: { marginBottom: 8 },
  siguienteTitulo: { fontSize: 16, fontWeight: '700', color: '#1e40af' },
  siguienteSub: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  legHint: { fontSize: 12, color: '#374151', marginTop: 4, fontWeight: '600' },
  count: { fontSize: 12, color: '#9ca3af', marginTop: 8 },
  ctaPrimary: {
    marginTop: 12,
    backgroundColor: '#667eea',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  ctaPrimaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  acercate: {
    marginTop: 12,
    fontSize: 13,
    color: '#6b7280',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: '#6b7280', marginBottom: 8 },
  card: {
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 14, fontWeight: '600', flex: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  cardAddr: { fontSize: 12, color: '#6b7280', marginTop: 4 },
  cardAmount: { fontSize: 13, fontWeight: '600', color: '#10b981', marginTop: 4 },
  ctaSmall: {
    marginTop: 8,
    backgroundColor: '#667eea',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  ctaSmallText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  incidenciaLink: { marginTop: 8, fontSize: 12, color: '#ef4444' },
  pendingHint: { fontSize: 11, color: '#9ca3af', marginBottom: 8 },
  pendingCard: {
    padding: 8,
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
    marginBottom: 6,
  },
  pendingTitle: { fontWeight: '600', fontSize: 12 },
  pendingSub: { fontSize: 11, color: '#6b7280' },
});
