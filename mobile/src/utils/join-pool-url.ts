import * as Linking from 'expo-linking';

export type JoinPoolParams = { poolId: string; token: string };
export type JoinPoolInput = { poolId?: string; token: string };

/** Extrae poolId y token de un deep link o URL de invitación. */
export function parseJoinPoolUrl(url: string): JoinPoolInput | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const parsed = Linking.parse(trimmed);
  const token = parsed.queryParams?.token;
  const poolId = parsed.queryParams?.poolId ?? parsed.queryParams?.pool_id;
  if (typeof token === 'string' && token) {
    if (typeof poolId === 'string' || typeof poolId === 'number') {
      return { poolId: String(poolId), token };
    }
    return { token };
  }
  if (/^[A-Za-z0-9_-]{12,}$/.test(trimmed)) {
    return { token: trimmed };
  }
  return null;
}

export function joinPoolRoute(params: JoinPoolInput): string {
  const poolParam = params.poolId ? `poolId=${encodeURIComponent(params.poolId)}&` : '';
  return `/join-pool?${poolParam}token=${encodeURIComponent(params.token)}`;
}
