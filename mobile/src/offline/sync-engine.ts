import type { OrderStatusType, PedidoResponse } from '../types/pedido';
import { pedidosApi } from '../services/api.service';
import {
  classifyHttpError,
  classifySuccess,
  isPermanentBlockForOrder,
  type MutationOutcome,
} from './error-classifier';
import { mergeOrdersWithSnapshots } from './order-merge';
import { OrderCache } from './order-cache';
import { OfflineMutationStore, offlineMutationStore } from './mutation-store';
import {
  BACKOFF_MS,
  type ConnectivityMode,
  type FlushResult,
  type OfflineConflict,
  type OfflineMutation,
  type OrderIncidentPayload,
  type OrderSnapshot,
  type OrderStatusPayload,
} from './types';

export interface OfflineApiAdapter {
  actualizarEstado: (orderId: number, status: OrderStatusType) => Promise<PedidoResponse>;
  reportarIncidencia: (
    orderId: number,
    code: string,
    notes?: string,
    riderLocation?: { latitude: number; longitude: number } | null,
  ) => Promise<void>;
  obtenerPorId: (orderId: number) => Promise<PedidoResponse>;
  obtenerActivosPorRepartidor: (riderId: number) => Promise<PedidoResponse[]>;
}

export interface SyncEngineListeners {
  onPendingCountChange?: (count: number) => void;
  onFlushingChange?: (flushing: boolean) => void;
  onLastErrorChange?: (error: string | null) => void;
  onConflict?: (conflict: OfflineConflict) => void;
  onOrdersMerged?: (orders: OrderSnapshot[]) => void;
  onDeliveredAcked?: () => void;
}

export interface SyncEngineDeps {
  store?: OfflineMutationStore;
  cache?: OrderCache;
  api?: OfflineApiAdapter;
  now?: () => number;
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
}

export class OfflineSyncEngine {
  private readonly store: OfflineMutationStore;
  private readonly cache: OrderCache;
  private readonly api: OfflineApiAdapter;
  private readonly now: () => number;
  private readonly setTimeoutFn: typeof setTimeout;
  private readonly clearTimeoutFn: typeof clearTimeout;

  private riderId: number | null = null;
  private connectivity: ConnectivityMode = 'online';
  private flushing = false;
  private paused = false;
  private backoffTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners: SyncEngineListeners = {};
  private snapshots: Record<number, OrderSnapshot> = {};
  private blockedOrders = new Set<number>();

  constructor(deps: SyncEngineDeps = {}) {
    this.store = deps.store ?? offlineMutationStore;
    this.cache = deps.cache ?? new OrderCache();
    this.api = deps.api ?? pedidosApi;
    this.now = deps.now ?? (() => Date.now());
    this.setTimeoutFn = deps.setTimeoutFn ?? setTimeout;
    this.clearTimeoutFn = deps.clearTimeoutFn ?? clearTimeout;
  }

  setListeners(listeners: SyncEngineListeners): void {
    this.listeners = listeners;
  }

  async init(riderId: number | null): Promise<void> {
    this.riderId = riderId;
    await this.store.init();
    this.emitPendingCount();
  }

  setConnectivity(mode: ConnectivityMode): void {
    const prev = this.connectivity;
    this.connectivity = mode;
    if (prev !== 'online' && mode === 'online' && !this.paused) {
      void this.flush();
    }
  }

  getSnapshots(): Record<number, OrderSnapshot> {
    return { ...this.snapshots };
  }

  setSnapshot(orderId: number, snapshot: OrderSnapshot): void {
    this.snapshots[orderId] = snapshot;
  }

  removeSnapshot(orderId: number): void {
    delete this.snapshots[orderId];
  }

  mergeWithServer(serverOrders: PedidoResponse[]): OrderSnapshot[] {
    const pendingByOrder = this.store.pendingCountsByOrder();
    const merged = mergeOrdersWithSnapshots(serverOrders, this.snapshots, pendingByOrder);
    for (const order of merged) {
      this.snapshots[order.id] = order;
    }
    return merged;
  }

  async persistOrdersCache(orders: PedidoResponse[]): Promise<void> {
    await this.cache.save(orders);
  }

  async loadOrdersCache(): Promise<PedidoResponse[]> {
    return this.cache.load();
  }

  getPendingCount(): number {
    return this.store.countPending();
  }

  isPaused(): boolean {
    return this.paused;
  }

  resumeAfterAuth(): void {
    this.paused = false;
    if (this.connectivity !== 'offline') {
      void this.flush();
    }
  }

  scheduleBackoff(): void {
    if (this.backoffTimer) return;
    const pending = this.store.getPending();
    if (pending.length === 0) return;
    const maxAttempts = Math.max(...pending.map((m) => m.attempts), 0);
    const idx = Math.min(maxAttempts, BACKOFF_MS.length - 1);
    const delay = BACKOFF_MS[idx];
    this.backoffTimer = this.setTimeoutFn(() => {
      this.backoffTimer = null;
      if (this.connectivity !== 'offline' && !this.paused) {
        void this.flush();
      }
    }, delay);
  }

  clearBackoff(): void {
    if (this.backoffTimer) {
      this.clearTimeoutFn(this.backoffTimer);
      this.backoffTimer = null;
    }
  }

  async flush(): Promise<FlushResult> {
    if (this.flushing || this.paused || this.riderId == null) {
      return { processed: 0, acked: 0, failed: 0, skipped: true };
    }
    if (this.connectivity === 'offline') {
      return { processed: 0, acked: 0, failed: 0, skipped: true };
    }

    this.flushing = true;
    this.listeners.onFlushingChange?.(true);

    let processed = 0;
    let acked = 0;
    let failed = 0;
    let deliveredAcked = false;

    try {
      await this.store.init();
      this.store.pruneAcked(this.now());
      const pending = this.store.sortForFlush(this.store.getPending());
      const mutationsById = new Map(this.store.getAll().map((m) => [m.id, m]));

      const flushMutation = async (mutation: OfflineMutation) => {
        if (this.blockedOrders.has(mutation.orderId)) return;

        const current = this.store.getAll().find((m) => m.id === mutation.id);
        if (!current || (current.state !== 'pending' && current.state !== 'in_flight')) {
          return;
        }

        processed += 1;
        await this.store.updateMutation(mutation.id, { state: 'in_flight' });
        mutationsById.set(mutation.id, { ...current, state: 'in_flight' });

        const outcome = await this.executeMutation(current);
        const handled = await this.applyOutcome(current, outcome);
        if (handled.action === 'ack') {
          acked += 1;
          if (
            mutation.type === 'ORDER_STATUS' &&
            (mutation.payload as OrderStatusPayload).status === 'DELIVERED'
          ) {
            deliveredAcked = true;
          }
        } else if (handled.action === 'conflict' || handled.action === 'pause') {
          failed += 1;
        }

        if (isPermanentBlockForOrder(current, outcome)) {
          this.blockedOrders.add(mutation.orderId);
        }
      };

      await pending.reduce<Promise<void>>(
        (chain, mutation) => chain.then(() => flushMutation(mutation)),
        Promise.resolve(),
      );

      if (this.riderId != null) {
        try {
          const serverOrders = await this.api.obtenerActivosPorRepartidor(this.riderId);
          const merged = this.mergeWithServer(serverOrders);
          await this.cache.save(serverOrders);
          this.listeners.onOrdersMerged?.(merged);
        } catch {
          /* refetch best effort */
        }
      }

      await this.store.setMeta({
        lastFlushAt: new Date(this.now()).toISOString(),
        lastFlushError: failed > 0 ? 'Algunos cambios no se sincronizaron' : null,
      });
      this.listeners.onLastErrorChange?.(failed > 0 ? 'Algunos cambios no se sincronizaron' : null);

      if (deliveredAcked) {
        this.listeners.onDeliveredAcked?.();
      }

      const remaining = this.store.countPending();
      this.emitPendingCount();
      if (remaining > 0 && failed === 0) {
        this.scheduleBackoff();
      } else if (remaining === 0) {
        this.clearBackoff();
      }
    } finally {
      this.flushing = false;
      this.listeners.onFlushingChange?.(false);
    }

    return { processed, acked, failed, skipped: false };
  }

  private emitPendingCount(): void {
    this.listeners.onPendingCountChange?.(this.store.countPending());
  }

  private async executeMutation(mutation: OfflineMutation): Promise<MutationOutcome> {
    try {
      if (mutation.type === 'ORDER_STATUS') {
        const { status } = mutation.payload as OrderStatusPayload;
        const order = await this.api.actualizarEstado(mutation.orderId, status);
        return classifySuccess(order);
      }
      const { code, notes, riderLatitude, riderLongitude } = mutation.payload as OrderIncidentPayload;
      const riderLocation =
        riderLatitude != null && riderLongitude != null
          ? { latitude: riderLatitude, longitude: riderLongitude }
          : null;
      await this.api.reportarIncidencia(mutation.orderId, code, notes, riderLocation);
      const order = await this.api.obtenerPorId(mutation.orderId);
      return classifySuccess(order);
    } catch (error) {
      let serverOrder: PedidoResponse | null = null;
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 400 || status === 404 || status === 409) {
        try {
          serverOrder = await this.api.obtenerPorId(mutation.orderId);
        } catch {
          serverOrder = null;
        }
      }
      return classifyHttpError(error, mutation, serverOrder, this.riderId);
    }
  }

  private async applyOutcome(
    mutation: OfflineMutation,
    outcome: MutationOutcome
  ): Promise<MutationOutcome> {
    switch (outcome.action) {
      case 'ack': {
        await this.store.markAcked(mutation.id, outcome.order);
        if (outcome.order) {
          const pending = this.store.pendingCountByOrder(mutation.orderId);
          if (pending === 0) {
            this.snapshots[mutation.orderId] = { ...outcome.order };
          } else {
            this.snapshots[mutation.orderId] = {
              ...outcome.order,
              ...this.snapshots[mutation.orderId],
              status: outcome.order.status,
            };
          }
        }
        return outcome;
      }
      case 'retry': {
        await this.store.updateMutation(mutation.id, {
          state: 'pending',
          attempts: mutation.attempts + 1,
          lastError: outcome.error,
        });
        this.scheduleBackoff();
        return outcome;
      }
      case 'pause': {
        this.paused = true;
        await this.store.updateMutation(mutation.id, {
          state: 'pending',
          attempts: mutation.attempts + 1,
          lastError: outcome.error,
        });
        this.listeners.onLastErrorChange?.(outcome.error);
        return outcome;
      }
      case 'conflict': {
        await this.store.updateMutation(mutation.id, {
          state: 'conflict',
          lastError: outcome.message,
        });
        this.listeners.onConflict?.({
          id: `${mutation.id}-conflict`,
          orderId: mutation.orderId,
          message: outcome.message,
          mutationId: mutation.id,
        });
        delete this.snapshots[mutation.orderId];
        return outcome;
      }
      default:
        return outcome;
    }
  }
}

export const offlineSyncEngine = new OfflineSyncEngine({ store: offlineMutationStore });
