import type { PedidoResponse } from '../types/pedido';
import type { OrderSnapshot } from './types';
import { maxStatus } from './status-rank';

export function mergeOrdersWithSnapshots(
  serverOrders: PedidoResponse[],
  snapshots: Record<number, OrderSnapshot>,
  pendingByOrderId: Record<number, number>
): OrderSnapshot[] {
  const byId = new Map<number, OrderSnapshot>();

  for (const order of serverOrders) {
    const snap = snapshots[order.id];
    const pending = pendingByOrderId[order.id] ?? snap?._pendingMutations ?? 0;
    if (pending > 0 && snap?._localStatus) {
      const mergedStatus = maxStatus(order.status, snap._localStatus);
      byId.set(order.id, {
        ...order,
        status: mergedStatus,
        _localStatus: snap._localStatus,
        _pendingMutations: pending,
        _syncPendingDelivered:
          snap._syncPendingDelivered ??
          (mergedStatus === 'DELIVERED' && order.status !== 'DELIVERED'),
      });
    } else {
      byId.set(order.id, { ...order });
    }
  }

  for (const [orderIdStr, snap] of Object.entries(snapshots)) {
    const orderId = Number(orderIdStr);
    const pending = pendingByOrderId[orderId] ?? snap._pendingMutations ?? 0;
    if (pending > 0 && !byId.has(orderId) && snap._localStatus) {
      byId.set(orderId, {
        ...snap,
        status: snap._localStatus,
        _pendingMutations: pending,
        _syncPendingDelivered: snap._syncPendingDelivered ?? snap._localStatus === 'DELIVERED',
      });
    }
  }

  return Array.from(byId.values());
}
