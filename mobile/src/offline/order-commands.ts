import type { OrderStatusType, PedidoResponse } from '../types/pedido';
import { optimisticStatusForIncident } from '../constants/incident-codes';
import { pedidosApi } from '../services/api.service';
import { OfflineMutationStore, offlineMutationStore } from './mutation-store';
import { OfflineSyncEngine, offlineSyncEngine } from './sync-engine';
import { fetchConnectivity } from './connectivity';
import { isAllowedLocalTransition } from './status-rank';
import type { ConnectivityMode, OrderSnapshot } from './types';
import { InvalidTransitionError } from './types';

export interface OrderCommandResult {
  order: OrderSnapshot;
  queued: boolean;
  mutationId?: string;
}

export interface OrderCommandDeps {
  store?: OfflineMutationStore;
  engine?: OfflineSyncEngine;
  api?: {
    actualizarEstado: typeof pedidosApi.actualizarEstado;
    reportarIncidencia: typeof pedidosApi.reportarIncidencia;
  };
  getConnectivity?: () => Promise<ConnectivityMode>;
}

export class OrderCommandService {
  private readonly store: OfflineMutationStore;
  private readonly engine: OfflineSyncEngine;
  private readonly api: OrderCommandDeps['api'];
  private readonly getConnectivity: () => Promise<ConnectivityMode>;

  constructor(deps: OrderCommandDeps = {}) {
    this.store = deps.store ?? offlineMutationStore;
    this.engine = deps.engine ?? offlineSyncEngine;
    this.api = deps.api ?? pedidosApi;
    this.getConnectivity = deps.getConnectivity ?? fetchConnectivity;
  }

  getEngine(): OfflineSyncEngine {
    return this.engine;
  }

  getStore(): OfflineMutationStore {
    return this.store;
  }

  private buildOptimisticSnapshot(
    current: PedidoResponse | OrderSnapshot,
    nextStatus: OrderStatusType,
    pendingCount: number,
    syncPendingDelivered = false
  ): OrderSnapshot {
    return {
      ...current,
      status: nextStatus,
      _localStatus: nextStatus,
      _pendingMutations: pendingCount,
      _syncPendingDelivered: syncPendingDelivered,
    };
  }

  async transitionStatus(
    currentOrder: PedidoResponse | OrderSnapshot,
    nextStatus: OrderStatusType
  ): Promise<OrderCommandResult> {
    await this.store.init();
    const connectivity = await this.getConnectivity();
    const currentStatus =
      ('_localStatus' in currentOrder && currentOrder._localStatus) ||
      currentOrder.status;

    if (connectivity === 'online') {
      try {
        const updated = await this.api!.actualizarEstado(currentOrder.id, nextStatus);
        const snapshot: OrderSnapshot = { ...updated };
        this.engine.setSnapshot(currentOrder.id, snapshot);
        return { order: snapshot, queued: false };
      } catch (error) {
        const isNetwork =
          !(error as { response?: unknown })?.response ||
          (error as { code?: string }).code === 'ERR_NETWORK' ||
          (error as { code?: string }).code === 'ECONNABORTED';
        if (!isNetwork) throw error;
      }
    }

    const mutation = await this.store.enqueue({
      type: 'ORDER_STATUS',
      orderId: currentOrder.id,
      payload: { status: nextStatus },
      expectedStatusBefore: currentStatus,
    });

    const pending = this.store.pendingCountByOrder(currentOrder.id);
    const snapshot = this.buildOptimisticSnapshot(
      currentOrder,
      nextStatus,
      pending,
      nextStatus === 'DELIVERED'
    );
    this.engine.setSnapshot(currentOrder.id, snapshot);

    if (connectivity !== 'offline') {
      void this.engine.flush();
    }

    return { order: snapshot, queued: true, mutationId: mutation.id };
  }

  async reportIncident(
    currentOrder: PedidoResponse | OrderSnapshot,
    code: string,
    notes: string,
    riderLocation?: { latitude: number; longitude: number } | null
  ): Promise<OrderCommandResult> {
    await this.store.init();
    const connectivity = await this.getConnectivity();
    const currentStatus =
      ('_localStatus' in currentOrder && currentOrder._localStatus) ||
      currentOrder.status;

    if (connectivity === 'online') {
      try {
        await this.api!.reportarIncidencia(currentOrder.id, code, notes, riderLocation);
        const updated = await pedidosApi.obtenerPorId(currentOrder.id);
        const snapshot: OrderSnapshot = { ...updated };
        this.engine.setSnapshot(currentOrder.id, snapshot);
        await this.store.supersedePendingDeliveredForOrder(currentOrder.id);
        return { order: snapshot, queued: false };
      } catch (error) {
        const isNetwork =
          !(error as { response?: unknown })?.response ||
          (error as { code?: string }).code === 'ERR_NETWORK' ||
          (error as { code?: string }).code === 'ECONNABORTED';
        if (!isNetwork) throw error;
      }
    }

    const mutation = await this.store.enqueue({
      type: 'ORDER_INCIDENT',
      orderId: currentOrder.id,
      payload: {
        code,
        notes,
        riderLatitude: riderLocation?.latitude ?? null,
        riderLongitude: riderLocation?.longitude ?? null,
      },
      expectedStatusBefore: currentStatus,
    });

    const pending = this.store.pendingCountByOrder(currentOrder.id);
    const optimisticStatus = optimisticStatusForIncident(code, currentStatus);
    const snapshot = this.buildOptimisticSnapshot(
      currentOrder,
      optimisticStatus,
      pending
    );
    this.engine.setSnapshot(currentOrder.id, snapshot);

    if (connectivity !== 'offline') {
      void this.engine.flush();
    }

    return { order: snapshot, queued: true, mutationId: mutation.id };
  }

  validateTransition(from: OrderStatusType, to: OrderStatusType): void {
    if (!isAllowedLocalTransition(from, to)) {
      throw new InvalidTransitionError(`Transición no permitida: ${from} → ${to}`);
    }
  }
}

export const orderCommandService = new OrderCommandService({
  store: offlineMutationStore,
  engine: offlineSyncEngine,
});
