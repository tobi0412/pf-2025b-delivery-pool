import { createClient } from '@supabase/supabase-js';

/**
 * Suscripción Supabase Realtime a `orders` y `riders`.
 * Si faltan EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY, devuelve un no-op.
 */
export function subscribeDeliveryPool(onChange: () => void): () => void {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return () => {};
  }

  const client = createClient(url, anonKey);
  const channel = client
    .channel('deliverypool-mobile')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'riders' },
      () => onChange()
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
