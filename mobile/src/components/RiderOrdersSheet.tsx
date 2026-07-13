import React, { useMemo } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import type { PedidoResponse } from '../types/pedido';
import type { Coordinates } from '../services/geocoding.service';
import { isWithinStopRadius, type RiderRoutePlan } from '../utils/rider-route-plan';
import type { RiderNavInstruction } from './RiderMapView';
import type { SheetSnap } from './RiderDraggableSheet';
import RiderSheetHint from './RiderSheetHint';
import RiderOrdersSummaryCard from './RiderOrdersSummaryCard';
import RiderActiveOrdersList from './RiderActiveOrdersList';
import { buildCollapsedIncidents } from './rider-orders-summary-utils';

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
  const collapsedIncidents = useMemo(() => {
    return buildCollapsedIncidents(pedidosActivos, onIncidencia);
  }, [pedidosActivos, onIncidencia]);

  const ctaLabel = (() => {
    if (!siguiente) return null;
    if (siguiente.kind === 'pickup') {
      return siguiente.orderIds.length === 1
        ? `Retiré pedido en ${siguiente.businessName}`
        : `Retiré pedidos en ${siguiente.businessName}`;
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
      <RiderOrdersSummaryCard
        plan={plan}
        pedidosActivos={pedidosActivos}
        pendientesCount={pendientes.length}
        repartidorLocation={repartidorLocation}
        navigationActive={navigationActive}
        navInstruction={navInstruction}
        onStartNavigation={onStartNavigation}
        onEndNavigation={onEndNavigation}
        onPrimaryCta={handlePrimaryCta}
        ctaLabel={ctaLabel}
        inRange={inRange}
      />

      {snap === 'collapsed' && pedidosActivos.length > 0 ? (
        <View style={styles.collapsedIncidents}>{collapsedIncidents}</View>
      ) : null}

      <RiderActiveOrdersList
        plan={plan}
        pedidosActivos={pedidosActivos}
        pendientes={pendientes}
        repartidorLocation={repartidorLocation}
        showList={showList}
        onRetirarEnComercio={onRetirarEnComercio}
        onEntregar={onEntregar}
        onIncidencia={onIncidencia}
        getEstadoColor={getEstadoColor}
        getEstadoTexto={getEstadoTexto}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 28 },
  collapsedIncidents: {
    marginTop: 10,
    marginBottom: 4,
    gap: 6,
  },
});
