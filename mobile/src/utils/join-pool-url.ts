import * as Linking from 'expo-linking';

export type JoinPoolParams = { poolId: string; token: string };

/** Extrae poolId y token de un deep link o URL de invitación. */
export function parseJoinPoolUrl(url: string): JoinPoolParams | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const parsed = Linking.parse(trimmed);
  const token = parsed.queryParams?.token;
  const poolId = parsed.queryParams?.poolId ?? parsed.queryParams?.pool_id;
  if (typeof token === 'string' && token && (typeof poolId === 'string' || typeof poolId === 'number')) {
    return { poolId: String(poolId), token };
  }
  return null;
}

export function joinPoolRoute(params: JoinPoolParams): string {
  return `/join-pool?poolId=${params.poolId}&token=${encodeURIComponent(params.token)}`;
}
