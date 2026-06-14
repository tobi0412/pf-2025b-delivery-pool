import type { Session } from '@supabase/supabase-js';
import type { RepartidorResponse } from '../../src/types/repartidor';
import type { ConnectivityMode, FlushResult } from '../../src/offline';
import type { PushNavigationIntent } from '../../src/utils/push-navigation';

export type MockAuthValue = {
  session: Session | null;
  repartidor: RepartidorResponse | null;
  loading: boolean;
  iniciarSesion: jest.Mock;
  registrar: jest.Mock;
  cerrarSesion: jest.Mock;
  recargarRepartidor: jest.Mock;
};

export type MockOfflineSyncValue = {
  connectivity: ConnectivityMode;
  offlinePendingCount: number;
  isFlushing: boolean;
  lastFlushError: string | null;
  conflicts: [];
  flushOfflineQueue: jest.Mock<Promise<FlushResult>>;
  dismissConflict: jest.Mock;
};

export type MockPushNavValue = {
  pendingIntent: PushNavigationIntent;
  consumeIntent: jest.Mock<PushNavigationIntent>;
};

export const mockAuthValue: MockAuthValue = {
  session: null,
  repartidor: null,
  loading: false,
  iniciarSesion: jest.fn(),
  registrar: jest.fn(),
  cerrarSesion: jest.fn(),
  recargarRepartidor: jest.fn(),
};

export const mockOfflineSyncValue: MockOfflineSyncValue = {
  connectivity: 'online',
  offlinePendingCount: 0,
  isFlushing: false,
  lastFlushError: null,
  conflicts: [],
  flushOfflineQueue: jest.fn().mockResolvedValue({ flushed: 0, failed: 0, conflicts: [] }),
  dismissConflict: jest.fn(),
};

export const mockPushNavValue: MockPushNavValue = {
  pendingIntent: null,
  consumeIntent: jest.fn().mockReturnValue(null),
};

export function resetMockProviders() {
  mockAuthValue.session = null;
  mockAuthValue.repartidor = null;
  mockAuthValue.loading = false;
  mockAuthValue.iniciarSesion.mockReset();
  mockAuthValue.registrar.mockReset();
  mockAuthValue.cerrarSesion.mockReset();
  mockAuthValue.recargarRepartidor.mockReset();

  mockOfflineSyncValue.connectivity = 'online';
  mockOfflineSyncValue.offlinePendingCount = 0;
  mockOfflineSyncValue.isFlushing = false;
  mockOfflineSyncValue.lastFlushError = null;
  mockOfflineSyncValue.flushOfflineQueue.mockReset();
  mockOfflineSyncValue.flushOfflineQueue.mockResolvedValue({ flushed: 0, failed: 0, conflicts: [] });
  mockOfflineSyncValue.dismissConflict.mockReset();

  mockPushNavValue.pendingIntent = null;
  mockPushNavValue.consumeIntent.mockReset();
  mockPushNavValue.consumeIntent.mockReturnValue(null);
}
