import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';
import { debounceTrailing } from '../utils/debounce';

export type RealtimeConnectionStatus = 'connected' | 'disconnected' | 'unconfigured';

export type DeliveryRealtimeSubscription = {
  unsubscribe: () => void;
  isConfigured: boolean;
};

type PostgresChangePayload = {
  new?: { pool_id?: number | null };
  old?: { pool_id?: number | null };
};

/**
 * Suscripción Supabase Realtime a `orders` y `riders` (solo el rider logueado).
 * Debounce interno: orders 2s, rider-profile 5s.
 */
export function subscribeDeliveryRealtime(options: {
  riderId: number;
  poolId: number | null;
  onOrdersChange: () => void;
  onRiderProfileChange: () => void;
  onShiftBookingsChange?: () => void;
  onCashSettlementsChange?: () => void;
  onConnectionStatus?: (status: RealtimeConnectionStatus) => void;
}): DeliveryRealtimeSubscription {
  const {
    riderId,
    poolId,
    onOrdersChange,
    onRiderProfileChange,
    onShiftBookingsChange,
    onCashSettlementsChange,
    onConnectionStatus,
  } = options;

  if (!supabase) {
    onConnectionStatus?.('unconfigured');
    return { unsubscribe: () => {}, isConfigured: false };
  }

  const client = supabase;

  const emitOrders = debounceTrailing(onOrdersChange, 2000);
  const emitRiderProfile = debounceTrailing(onRiderProfileChange, 5000);
  const emitShiftBookings = onShiftBookingsChange
    ? debounceTrailing(onShiftBookingsChange, 2000)
    : () => {};
  const emitCashSettlements = onCashSettlementsChange
    ? debounceTrailing(onCashSettlementsChange, 2000)
    : () => {};

  const shouldHandleOrderEvent = (payload: PostgresChangePayload) => {
    if (poolId == null) return true;
    const eventPoolId = payload.new?.pool_id ?? payload.old?.pool_id;
    if (eventPoolId == null) return true;
    return eventPoolId === poolId;
  };

  let channel: RealtimeChannel | null = null;

  channel = client
    .channel(`deliverypool-mobile-${riderId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders' },
      (payload) => {
        if (shouldHandleOrderEvent(payload as PostgresChangePayload)) {
          emitOrders();
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'riders',
        filter: `id=eq.${riderId}`,
      },
      () => emitRiderProfile()
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'shift_reservations',
        filter: `rider_id=eq.${riderId}`,
      },
      () => emitShiftBookings()
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'payments',
        filter: `rider_id=eq.${riderId}`,
      },
      () => emitCashSettlements()
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        onConnectionStatus?.('connected');
      } else if (
        status === 'CHANNEL_ERROR' ||
        status === 'TIMED_OUT' ||
        status === 'CLOSED'
      ) {
        onConnectionStatus?.('disconnected');
      }
    });

  return {
    isConfigured: true,
    unsubscribe: () => {
      if (channel) {
        void client.removeChannel(channel);
        channel = null;
      }
    },
  };
}
