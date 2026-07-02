import React, {
  createContext,
  useCallback,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react';
import * as Notifications from 'expo-notifications';
import { parsePushNavigationIntent, PushNavigationIntent } from '../utils/push-navigation';

interface PushNavigationContextType {
  pendingIntent: PushNavigationIntent;
  consumeIntent: () => PushNavigationIntent;
}

const PushNavigationContext = createContext<PushNavigationContextType | undefined>(undefined);

export function PushNavigationProvider({ children }: { children: ReactNode }) {
  const [pendingIntent, setPendingIntent] = useState<PushNavigationIntent>(null);
  const handledColdStartRef = useRef(false);

  const applyIntent = useCallback((data: unknown) => {
    const intent = parsePushNavigationIntent(data);
    if (intent) {
      setPendingIntent(intent);
    }
  }, []);

  useEffect(() => {
    if (handledColdStartRef.current) return;
    handledColdStartRef.current = true;
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response?.notification.request.content.data) {
        applyIntent(response.notification.request.content.data);
      }
    });
  }, [applyIntent]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      applyIntent(response.notification.request.content.data);
    });
    return () => sub.remove();
  }, [applyIntent]);

  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener((notification) => {
      applyIntent(notification.request.content.data);
    });
    return () => sub.remove();
  }, [applyIntent]);

  const consumeIntent = useCallback(() => {
    const current = pendingIntent;
    if (current) {
      setPendingIntent(null);
    }
    return current;
  }, [pendingIntent]);

  const contextValue = useMemo(
    () => ({ pendingIntent, consumeIntent }),
    [pendingIntent, consumeIntent],
  );

  return (
    <PushNavigationContext.Provider value={contextValue}>
      {children}
    </PushNavigationContext.Provider>
  );
}

export function usePushNavigation() {
  const ctx = use(PushNavigationContext);
  if (!ctx) {
    throw new Error('usePushNavigation debe usarse dentro de PushNavigationProvider');
  }
  return ctx;
}
