import React from 'react';
import { Text, StyleSheet } from 'react-native';
import OpacityPressable from './OpacityPressable';
import type { PedidoResponse } from '../types/pedido';
import type { OrderSnapshot } from '../offline/types';
import { canReportIncident } from '../offline/status-rank';
import { riderUi } from '../theme/rider-ui';

function effectiveStatus(p: PedidoResponse | OrderSnapshot) {
  return ('_localStatus' in p && p._localStatus) || p.status;
}

export function buildCollapsedIncidents(
  pedidosActivos: PedidoResponse[],
  onIncidencia: (pedidoId: number) => void,
) {
  const nodes: React.ReactNode[] = [];
  for (const p of pedidosActivos) {
    if (!canReportIncident(effectiveStatus(p))) continue;
    nodes.push(
      <OpacityPressable
        key={p.id}
        onPress={() => onIncidencia(p.id)}
        style={styles.incidenciaTouch}
        hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
      >
        <Text style={styles.incidenciaLink}>{`Reportar incidencia · pedido #${p.id}`}</Text>
      </OpacityPressable>,
    );
  }
  return nodes;
}

const styles = StyleSheet.create({
  incidenciaTouch: { marginTop: 8, alignSelf: 'flex-start' },
  incidenciaLink: { fontSize: 12, color: riderUi.danger, fontWeight: '700' },
});
