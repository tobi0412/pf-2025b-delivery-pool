import React, {
  createContext,
  useCallback,
  use,
  useEffect,
  useReducer,
  useRef,
  useMemo,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  subscribeDeliveryRealtime,
  type RealtimeConnectionStatus,
} from '../services/supabase-realtime.service';
import {
  offlineSyncEngine,
} from '../offline/sync-engine';
import {
  subscribeConnectivity,
} from '../offline/connectivity';
import type {
  ConnectivityMode,
  FlushResult,
  OfflineConflict,
} from '../offline/types';
import {
  deliverySyncOfflineReducer,
  initialDeliverySyncOfflineState,
} from './delivery-sync-offline-state';
import { useAuth } from './AuthContext';

const POLL_INTERVAL_MS = 15_000;
const POLL_INTERVAL_WAITING_MS = 8_000;
const BACKUP_POLL_INTERVAL_MS = 20_000;
const REALTIME_CONNECT_TIMEOUT_MS = 5_000;

type SyncListener = {
  id: symbol;
  onOrdersChange?: () => void;
  onRiderProfileChange?: () => void;
  onShiftBookingsChange?: () => void;
  onCashSettlementsChange?: () => void;
};

type DeliverySyncContextValue = {
  realtimeStatus: RealtimeConnectionStatus;
  connectivity: ConnectivityMode;
  offlinePendingCount: number;
  isFlushing: boolean;
  lastFlushError: string | null;
  conflicts: OfflineConflict[];
  registerListener: (listener: Omit<SyncListener, 'id'>) => () => void;
  setOrdersPollingMode: (mode: 'normal' | 'waiting' | 'idle') => void;
  flushOfflineQueue: () => Promise<FlushResult>;
  dismissConflict: (id: string) => void;
};

const DeliverySyncContext = createContext<DeliverySyncContextValue | undefined>(
  undefined
);

export function DeliverySyncProvider({ children }: { children: ReactNode }) {
  const { repartidor, recargarRepartidor } = useAuth();
  const [realtimeStatus, dispatchRealtimeStatus] = useReducer(
    (_state: RealtimeConnectionStatus, status: RealtimeConnectionStatus) => status,
    'unconfigured',
  );
  const [offlineSync, dispatchOfflineSync] = useReducer(
    deliverySyncOfflineReducer,
    initialDeliverySyncOfflineState,
  );
  const { connectivity, offlinePendingCount, isFlushing, lastFlushError, conflicts } = offlineSync;

  const listenersRef = useRef<SyncListener[]>([]);
  const realtimeConnectedRef = useRef(false);
  const ordersPollingModeRef = useRef<'normal' | 'waiting' | 'idle'>('idle');
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const restartPollingRef = useRef<() => void>(() => {});
  const emitOrdersRef = useRef<() => void>(() => {});
  const emitRiderProfileRef = useRef<() => void>(() => {});
  const emitShiftBookingsRef = useRef<() => void>(() => {});
  const emitCashSettlementsRef = useRef<() => void>(() => {});

  const emitOrders = useCallback(() => {
    listenersRef.current.forEach((l) => l.onOrdersChange?.());
  }, []);

  const emitRiderProfile = useCallback(() => {
    listenersRef.current.forEach((l) => l.onRiderProfileChange?.());
  }, []);

  const emitShiftBookings = useCallback(() => {
    listenersRef.current.forEach((l) => l.onShiftBookingsChange?.());
  }, []);

  const emitCashSettlements = useCallback(() => {
    listenersRef.current.forEach((l) => l.onCashSettlementsChange?.());
  }, []);

  useEffect(() => {
    emitOrdersRef.current = emitOrders;
    emitRiderProfileRef.current = emitRiderProfile;
    emitShiftBookingsRef.current = emitShiftBookings;
    emitCashSettlementsRef.current = emitCashSettlements;
  }, [emitOrders, emitRiderProfile, emitShiftBookings, emitCashSettlements]);

  const registerListener = useCallback(
    (listener: Omit<SyncListener, 'id'>) => {
      const entry: SyncListener = { id: Symbol(), ...listener };
      listenersRef.current = [...listenersRef.current, entry];
      return () => {
        listenersRef.current = listenersRef.current.filter((l) => l.id !== entry.id);
      };
    },
    []
  );

  const setOrdersPollingMode = useCallback((mode: 'normal' | 'waiting' | 'idle') => {
    ordersPollingModeRef.current = mode;
    restartPollingRef.current();
  }, []);

  const flushOfflineQueue = useCallback(async (): Promise<FlushResult> => {
    return offlineSyncEngine.flush();
  }, []);

  const dismissConflict = useCallback((id: string) => {
    dispatchOfflineSync({ type: 'dismiss_conflict', id });
  }, []);

  useEffect(() => {
    offlineSyncEngine.setListeners({
      onPendingCountChange: (count) =>
        dispatchOfflineSync({ type: 'set_pending_count', count }),
      onFlushingChange: (flushing) =>
        dispatchOfflineSync({ type: 'set_flushing', flushing }),
      onLastErrorChange: (error) =>
        dispatchOfflineSync({ type: 'set_last_error', error }),
      onConflict: (conflict) =>
        dispatchOfflineSync({ type: 'add_conflict', conflict }),
      onOrdersMerged: () => emitOrdersRef.current(),
      onDeliveredAcked: () => {
        void recargarRepartidor().catch((err) =>
          console.error('Error recargando repartidor tras sync offline:', err)
        );
      },
    });
  }, [recargarRepartidor]);

  useEffect(() => {
    const riderId = repartidor?.id ?? null;
    void offlineSyncEngine.init(riderId).then(() => {
      dispatchOfflineSync({
        type: 'set_pending_count',
        count: offlineSyncEngine.getPendingCount(),
      });
    });
  }, [repartidor?.id]);

  useEffect(() => {
    const unsub = subscribeConnectivity((mode) => {
      dispatchOfflineSync({ type: 'set_connectivity', connectivity: mode });
      offlineSyncEngine.setConnectivity(mode);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && connectivity !== 'offline') {
        void offlineSyncEngine.flush();
      }
    });
    return () => sub.remove();
  }, [connectivity]);

  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data as Record<string, unknown> | undefined;
      if (data?.type === 'ORDER_DESTINATION_UPDATED' || data?.type === 'ORDER_ASSIGNED') {
        emitOrdersRef.current();
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const riderId = repartidor?.id;
    if (riderId == null) {
      dispatchRealtimeStatus('unconfigured');
      realtimeConnectedRef.current = false;
      return;
    }

    let connectTimeout: ReturnType<typeof setTimeout> | null = null;
    let appState: AppStateStatus = AppState.currentState;

    const pollIntervalMs = () => {
      if (ordersPollingModeRef.current === 'waiting') return POLL_INTERVAL_WAITING_MS;
      if (realtimeConnectedRef.current) return BACKUP_POLL_INTERVAL_MS;
      return POLL_INTERVAL_MS;
    };

    const stopPolling = () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };

    const tick = () => {
      if (appState === 'active') {
        emitOrdersRef.current();
        emitShiftBookingsRef.current();
        emitCashSettlementsRef.current();
      }
    };

    const restartPolling = () => {
      stopPolling();
      if (appState !== 'active') return;
      tick();
      pollTimerRef.current = setInterval(tick, pollIntervalMs());
    };

    restartPollingRef.current = restartPolling;

    const poolId = repartidor?.pool_id ?? null;

    const sub = subscribeDeliveryRealtime({
      riderId,
      poolId,
      onOrdersChange: () => emitOrdersRef.current(),
      onRiderProfileChange: () => emitRiderProfileRef.current(),
      onShiftBookingsChange: () => emitShiftBookingsRef.current(),
      onCashSettlementsChange: () => emitCashSettlementsRef.current(),
      onConnectionStatus: (status) => {
        dispatchRealtimeStatus(status);
        realtimeConnectedRef.current = status === 'connected';
        if (status === 'connected') {
          if (connectTimeout) {
            clearTimeout(connectTimeout);
            connectTimeout = null;
          }
          if (connectivity !== 'offline') {
            void offlineSyncEngine.flush();
          }
          restartPolling();
        } else if (status === 'disconnected') {
          restartPolling();
        }
      },
    });

    dispatchRealtimeStatus(sub.isConfigured ? 'disconnected' : 'unconfigured');
    restartPolling();
    if (sub.isConfigured) {
      connectTimeout = setTimeout(() => {
        if (!realtimeConnectedRef.current) {
          restartPolling();
        }
      }, REALTIME_CONNECT_TIMEOUT_MS);
    }

    const appSub = AppState.addEventListener('change', (next) => {
      appState = next;
      if (next !== 'active') {
        stopPolling();
      } else {
        restartPolling();
      }
    });

    return () => {
      sub.unsubscribe();
      stopPolling();
      if (connectTimeout) clearTimeout(connectTimeout);
      appSub.remove();
      realtimeConnectedRef.current = false;
      restartPollingRef.current = () => {};
    };
  }, [repartidor?.id, repartidor?.pool_id, connectivity]);

  const contextValue = useMemo(
    () => ({
      realtimeStatus,
      connectivity,
      offlinePendingCount,
      isFlushing,
      lastFlushError,
      conflicts,
      registerListener,
      setOrdersPollingMode,
      flushOfflineQueue,
      dismissConflict,
    }),
    [
      realtimeStatus,
      connectivity,
      offlinePendingCount,
      isFlushing,
      lastFlushError,
      conflicts,
      registerListener,
      setOrdersPollingMode,
      flushOfflineQueue,
      dismissConflict,
    ],
  );

  return (
    <DeliverySyncContext.Provider value={contextValue}>
      {children}
    </DeliverySyncContext.Provider>
  );
}

export function useDeliveryOrdersPollingMode(mode: 'normal' | 'waiting' | 'idle') {
  const ctx = use(DeliverySyncContext);
  if (!ctx) {
    throw new Error('useDeliveryOrdersPollingMode debe usarse dentro de DeliverySyncProvider');
  }
  useEffect(() => {
    ctx.setOrdersPollingMode(mode);
    return () => ctx.setOrdersPollingMode('idle');
  }, [ctx, mode]);
}

export function useDeliverySync(options: {
  onOrdersChange?: () => void;
  onRiderProfileChange?: () => void;
  onShiftBookingsChange?: () => void;
  onCashSettlementsChange?: () => void;
}) {
  const ctx = use(DeliverySyncContext);
  if (!ctx) {
    throw new Error('useDeliverySync debe usarse dentro de DeliverySyncProvider');
  }

  const ordersRef = useRef(options.onOrdersChange);
  const riderRef = useRef(options.onRiderProfileChange);
  const shiftsRef = useRef(options.onShiftBookingsChange);
  const settlementsRef = useRef(options.onCashSettlementsChange);
  ordersRef.current = options.onOrdersChange;
  riderRef.current = options.onRiderProfileChange;
  shiftsRef.current = options.onShiftBookingsChange;
  settlementsRef.current = options.onCashSettlementsChange;

  useEffect(() => {
    return ctx.registerListener({
      onOrdersChange: () => ordersRef.current?.(),
      onRiderProfileChange: () => riderRef.current?.(),
      onShiftBookingsChange: () => shiftsRef.current?.(),
      onCashSettlementsChange: () => settlementsRef.current?.(),
    });
  }, [ctx]);
}

export function useDeliveryRealtimeStatus(): RealtimeConnectionStatus {
  const ctx = use(DeliverySyncContext);
  if (!ctx) {
    throw new Error('useDeliveryRealtimeStatus debe usarse dentro de DeliverySyncProvider');
  }
  return ctx.realtimeStatus;
}

export function useOfflineSync() {
  const ctx = use(DeliverySyncContext);
  if (!ctx) {
    throw new Error('useOfflineSync debe usarse dentro de DeliverySyncProvider');
  }
  return {
    connectivity: ctx.connectivity,
    offlinePendingCount: ctx.offlinePendingCount,
    isFlushing: ctx.isFlushing,
    lastFlushError: ctx.lastFlushError,
    conflicts: ctx.conflicts,
    flushOfflineQueue: ctx.flushOfflineQueue,
    dismissConflict: ctx.dismissConflict,
  };
}
