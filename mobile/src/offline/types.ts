import type { OrderStatusType, PedidoResponse } from '../types/pedido';

export type MutationType = 'ORDER_STATUS' | 'ORDER_INCIDENT';

export type MutationState =
  | 'pending'
  | 'in_flight'
  | 'acked'
  | 'failed'
  | 'conflict'
  | 'superseded';

export type ConnectivityMode = 'online' | 'degraded' | 'offline';

export type OrderStatusPayload = { status: OrderStatusType };
export type OrderIncidentPayload = {
  code: string;
  notes: string;
  riderLatitude?: number | null;
  riderLongitude?: number | null;
};

export type OfflineMutationPayload = OrderStatusPayload | OrderIncidentPayload;

export interface OfflineMutation {
  id: string;
  type: MutationType;
  orderId: number;
  payload: OfflineMutationPayload;
  clientSequence: number;
  createdAt: string;
  expectedStatusBefore?: OrderStatusType;
  attempts: number;
  lastError?: string;
  state: MutationState;
}

export interface SyncMeta {
  lastFlushAt?: string;
  lastFlushError?: string | null;
  schemaVersion: number;
}

export interface OrderSnapshot extends PedidoResponse {
  _localStatus?: OrderStatusType;
  _pendingMutations?: number;
  _syncPendingDelivered?: boolean;
}

export interface OfflineConflict {
  id: string;
  orderId: number;
  message: string;
  mutationId: string;
}

export interface FlushResult {
  processed: number;
  acked: number;
  failed: number;
  skipped: boolean;
}

export const STORAGE_KEYS = {
  mutations: '@dp/offline/mutations/v1',
  syncMeta: '@dp/offline/sync/meta/v1',
  ordersCache: '@dp/offline/orders/cache/v1',
} as const;

export const MAX_PENDING_MUTATIONS = 50;
export const SCHEMA_VERSION = 1;
export const BACKOFF_MS = [2000, 5000, 15000, 60000] as const;
export const ACKED_RETENTION_MS = 24 * 60 * 60 * 1000;

export class QueueFullError extends Error {
  constructor() {
    super('Sincronizá antes de continuar: hay demasiados cambios pendientes.');
    this.name = 'QueueFullError';
  }
}

export class InvalidTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTransitionError';
  }
}
