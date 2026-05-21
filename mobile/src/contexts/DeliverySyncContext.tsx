import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import {
  subscribeDeliveryRealtime,
  type RealtimeConnectionStatus,
} from '../services/supabase-realtime.service';
import { useAuth } from './AuthContext';

const POLL_INTERVAL_MS = 30_000;
const REALTIME_CONNECT_TIMEOUT_MS = 5_000;

type SyncListener = {
  id: symbol;
  onOrdersChange?: () => void;
  onRiderProfileChange?: () => void;
  onShiftBookingsChange?: () => void;
};

type DeliverySyncContextValue = {
  realtimeStatus: RealtimeConnectionStatus;
  registerListener: (listener: Omit<SyncListener, 'id'>) => () => void;
};

const DeliverySyncContext = createContext<DeliverySyncContextValue | undefined>(
  undefined
);

export function DeliverySyncProvider({ children }: { children: ReactNode }) {
  const { repartidor } = useAuth();
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeConnectionStatus>('unconfigured');
  const listenersRef = useRef<SyncListener[]>([]);
  const realtimeConnectedRef = useRef(false);
  const emitOrdersRef = useRef<() => void>(() => {});
  const emitRiderProfileRef = useRef<() => void>(() => {});
  const emitShiftBookingsRef = useRef<() => void>(() => {});

  const emitOrders = useCallback(() => {
    listenersRef.current.forEach((l) => l.onOrdersChange?.());
  }, []);

  const emitRiderProfile = useCallback(() => {
    listenersRef.current.forEach((l) => l.onRiderProfileChange?.());
  }, []);

  const emitShiftBookings = useCallback(() => {
    listenersRef.current.forEach((l) => l.onShiftBookingsChange?.());
  }, []);

  useEffect(() => {
    emitOrdersRef.current = emitOrders;
    emitRiderProfileRef.current = emitRiderProfile;
    emitShiftBookingsRef.current = emitShiftBookings;
  }, [emitOrders, emitRiderProfile, emitShiftBookings]);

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

  useEffect(() => {
    const riderId = repartidor?.id;
    if (riderId == null) {
      setRealtimeStatus('unconfigured');
      realtimeConnectedRef.current = false;
      return;
    }

    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let connectTimeout: ReturnType<typeof setTimeout> | null = null;
    let appState: AppStateStatus = AppState.currentState;

    const stopPolling = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const startPolling = () => {
      if (pollTimer) return;
      pollTimer = setInterval(() => {
        if (appState === 'active') {
          emitOrdersRef.current();
        }
      }, POLL_INTERVAL_MS);
    };

    const sub = subscribeDeliveryRealtime({
      riderId,
      poolId: repartidor.pool_id ?? null,
      onOrdersChange: () => emitOrdersRef.current(),
      onRiderProfileChange: () => emitRiderProfileRef.current(),
      onShiftBookingsChange: () => emitShiftBookingsRef.current(),
      onConnectionStatus: (status) => {
        setRealtimeStatus(status);
        realtimeConnectedRef.current = status === 'connected';
        if (status === 'connected') {
          stopPolling();
          if (connectTimeout) {
            clearTimeout(connectTimeout);
            connectTimeout = null;
          }
        } else if (status === 'disconnected') {
          startPolling();
        }
      },
    });

    if (!sub.isConfigured) {
      setRealtimeStatus('unconfigured');
      startPolling();
    } else {
      setRealtimeStatus('disconnected');
      connectTimeout = setTimeout(() => {
        if (!realtimeConnectedRef.current) {
          startPolling();
        }
      }, REALTIME_CONNECT_TIMEOUT_MS);
    }

    const appSub = AppState.addEventListener('change', (next) => {
      appState = next;
      if (next !== 'active') {
        stopPolling();
      } else if (!realtimeConnectedRef.current || !sub.isConfigured) {
        startPolling();
      }
    });

    return () => {
      sub.unsubscribe();
      stopPolling();
      if (connectTimeout) clearTimeout(connectTimeout);
      appSub.remove();
      realtimeConnectedRef.current = false;
    };
  }, [repartidor?.id, repartidor?.pool_id]);

  return (
    <DeliverySyncContext.Provider value={{ realtimeStatus, registerListener }}>
      {children}
    </DeliverySyncContext.Provider>
  );
}

export function useDeliverySync(options: {
  onOrdersChange?: () => void;
  onRiderProfileChange?: () => void;
  onShiftBookingsChange?: () => void;
}) {
  const ctx = useContext(DeliverySyncContext);
  if (!ctx) {
    throw new Error('useDeliverySync debe usarse dentro de DeliverySyncProvider');
  }

  const ordersRef = useRef(options.onOrdersChange);
  const riderRef = useRef(options.onRiderProfileChange);
  const shiftsRef = useRef(options.onShiftBookingsChange);
  ordersRef.current = options.onOrdersChange;
  riderRef.current = options.onRiderProfileChange;
  shiftsRef.current = options.onShiftBookingsChange;

  useEffect(() => {
    return ctx.registerListener({
      onOrdersChange: () => ordersRef.current?.(),
      onRiderProfileChange: () => riderRef.current?.(),
      onShiftBookingsChange: () => shiftsRef.current?.(),
    });
  }, [ctx]);
}

export function useDeliveryRealtimeStatus(): RealtimeConnectionStatus {
  const ctx = useContext(DeliverySyncContext);
  if (!ctx) {
    throw new Error('useDeliveryRealtimeStatus debe usarse dentro de DeliverySyncProvider');
  }
  return ctx.realtimeStatus;
}
