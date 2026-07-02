import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OrderStatusType } from '../types/pedido';
import {
  ACKED_RETENTION_MS,
  InvalidTransitionError,
  MAX_PENDING_MUTATIONS,
  QueueFullError,
  SCHEMA_VERSION,
  STORAGE_KEYS,
  type MutationType,
  type OfflineMutation,
  type OfflineMutationPayload,
  type SyncMeta,
} from './types';
import { canReportIncident, isAllowedLocalTransition } from './status-rank';

export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface EnqueueInput {
  type: MutationType;
  orderId: number;
  payload: OfflineMutationPayload;
  expectedStatusBefore: OrderStatusType;
  id?: string;
  createdAt?: string;
}

function createId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export class OfflineMutationStore {
  private mutations: OfflineMutation[] = [];
  private meta: SyncMeta = { schemaVersion: SCHEMA_VERSION };
  private loaded = false;
  private sequenceByOrder = new Map<number, number>();

  constructor(private readonly storage: StorageAdapter = AsyncStorage) {}

  async init(): Promise<void> {
    if (this.loaded) return;
    const [rawMutations, rawMeta] = await Promise.all([
      this.storage.getItem(STORAGE_KEYS.mutations),
      this.storage.getItem(STORAGE_KEYS.syncMeta),
    ]);

    if (rawMutations) {
      try {
        this.mutations = JSON.parse(rawMutations) as OfflineMutation[];
      } catch {
        this.mutations = [];
      }
    }

    if (rawMeta) {
      try {
        this.meta = { ...this.meta, ...(JSON.parse(rawMeta) as SyncMeta) };
      } catch {
        /* keep defaults */
      }
    }

    this.recoverInFlight();
    this.rebuildSequences();
    this.pruneAcked();
    await this.persist();
    this.loaded = true;
  }

  getMeta(): SyncMeta {
    return { ...this.meta };
  }

  async setMeta(patch: Partial<SyncMeta>): Promise<void> {
    this.meta = { ...this.meta, ...patch };
    await this.storage.setItem(STORAGE_KEYS.syncMeta, JSON.stringify(this.meta));
  }

  getAll(): OfflineMutation[] {
    return [...this.mutations];
  }

  getPending(): OfflineMutation[] {
    return this.mutations.filter((m) => m.state === 'pending' || m.state === 'in_flight');
  }

  countPending(): number {
    return this.mutations.filter((m) => m.state === 'pending' || m.state === 'in_flight').length;
  }

  pendingCountByOrder(orderId: number): number {
    return this.mutations.filter(
      (m) =>
        m.orderId === orderId &&
        (m.state === 'pending' || m.state === 'in_flight')
    ).length;
  }

  pendingCountsByOrder(): Record<number, number> {
    const counts: Record<number, number> = {};
    for (const m of this.mutations) {
      if (m.state === 'pending' || m.state === 'in_flight') {
        counts[m.orderId] = (counts[m.orderId] ?? 0) + 1;
      }
    }
    return counts;
  }

  async enqueue(input: EnqueueInput): Promise<OfflineMutation> {
    if (this.loaded && this.countPending() >= MAX_PENDING_MUTATIONS) {
      throw new QueueFullError();
    }
    if (!this.loaded) {
      await this.init();
    }
    if (this.countPending() >= MAX_PENDING_MUTATIONS) {
      throw new QueueFullError();
    }

    if (input.type === 'ORDER_STATUS') {
      const to = (input.payload as { status: OrderStatusType }).status;
      if (!isAllowedLocalTransition(input.expectedStatusBefore, to)) {
        throw new InvalidTransitionError(
          `Transición no permitida: ${input.expectedStatusBefore} → ${to}`
        );
      }
    } else if (!canReportIncident(input.expectedStatusBefore)) {
      throw new InvalidTransitionError(
        `No se puede reportar incidencia en estado ${input.expectedStatusBefore}`
      );
    }

    const nextSeq = (this.sequenceByOrder.get(input.orderId) ?? 0) + 1;
    this.sequenceByOrder.set(input.orderId, nextSeq);

    const mutation: OfflineMutation = {
      id: input.id ?? createId(),
      type: input.type,
      orderId: input.orderId,
      payload: input.payload,
      clientSequence: nextSeq,
      createdAt: input.createdAt ?? new Date().toISOString(),
      expectedStatusBefore: input.expectedStatusBefore,
      attempts: 0,
      state: 'pending',
    };

    this.mutations.push(mutation);
    await this.persist();
    return mutation;
  }

  sortForFlush(items: OfflineMutation[]): OfflineMutation[] {
    return [...items].sort((a, b) => {
      const t = a.createdAt.localeCompare(b.createdAt);
      if (t !== 0) return t;
      return a.clientSequence - b.clientSequence;
    });
  }

  async updateMutation(
    id: string,
    patch: Partial<OfflineMutation>
  ): Promise<OfflineMutation | null> {
    await this.init();
    const idx = this.mutations.findIndex((m) => m.id === id);
    if (idx < 0) return null;
    this.mutations[idx] = { ...this.mutations[idx], ...patch };
    await this.persist();
    return this.mutations[idx];
  }

  async markAcked(id: string, orderResponse?: unknown): Promise<void> {
    await this.updateMutation(id, { state: 'acked', lastError: undefined });
    void orderResponse;
    await this.discardSupersededDelivered(id);
  }

  async discardSupersededDelivered(ackedMutationId: string): Promise<void> {
    const acked = this.mutations.find((m) => m.id === ackedMutationId);
    if (!acked || acked.type !== 'ORDER_INCIDENT') return;

    let changed = false;
    this.mutations = this.mutations.map((m) => {
      if (
        m.orderId === acked.orderId &&
        m.state === 'pending' &&
        m.type === 'ORDER_STATUS' &&
        (m.payload as { status: OrderStatusType }).status === 'DELIVERED'
      ) {
        changed = true;
        return { ...m, state: 'superseded' as const, lastError: 'Obsoleto tras incidencia' };
      }
      return m;
    });

    if (changed) await this.persist();
  }

  async supersedePendingDeliveredForOrder(orderId: number): Promise<void> {
    let changed = false;
    this.mutations = this.mutations.map((m) => {
      if (
        m.orderId === orderId &&
        (m.state === 'pending' || m.state === 'in_flight') &&
        m.type === 'ORDER_STATUS' &&
        (m.payload as { status: OrderStatusType }).status === 'DELIVERED'
      ) {
        changed = true;
        return { ...m, state: 'superseded' as const, lastError: 'Obsoleto tras incidencia' };
      }
      return m;
    });
    if (changed) await this.persist();
  }

  recoverInFlight(): void {
    let changed = false;
    this.mutations = this.mutations.map((m) => {
      if (m.state === 'in_flight') {
        changed = true;
        return { ...m, state: 'pending' as const };
      }
      return m;
    });
    if (changed) void this.persist();
  }

  pruneAcked(now = Date.now()): void {
    const cutoff = now - ACKED_RETENTION_MS;
    const before = this.mutations.length;
    this.mutations = this.mutations.filter((m) => {
      if (m.state !== 'acked' && m.state !== 'superseded') return true;
      const ts = Date.parse(m.createdAt);
      return Number.isNaN(ts) || ts >= cutoff;
    });
    if (this.mutations.length !== before) void this.persist();
  }

  private rebuildSequences(): void {
    this.sequenceByOrder.clear();
    for (const m of this.mutations) {
      const current = this.sequenceByOrder.get(m.orderId) ?? 0;
      if (m.clientSequence > current) {
        this.sequenceByOrder.set(m.orderId, m.clientSequence);
      }
    }
  }

  private async persist(): Promise<void> {
    await this.storage.setItem(STORAGE_KEYS.mutations, JSON.stringify(this.mutations));
  }

  /** Test helper */
  async _reset(): Promise<void> {
    this.mutations = [];
    this.meta = { schemaVersion: SCHEMA_VERSION };
    this.sequenceByOrder.clear();
    this.loaded = false;
    await Promise.all([
      this.storage.setItem(STORAGE_KEYS.mutations, '[]'),
      this.storage.setItem(STORAGE_KEYS.syncMeta, JSON.stringify(this.meta)),
    ]);
  }
}

export const offlineMutationStore = new OfflineMutationStore();
