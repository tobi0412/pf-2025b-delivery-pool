import type { PoolJoinRequest } from '../types/pool-discovery';

export function pickActiveJoinRequest(requests: PoolJoinRequest[]): PoolJoinRequest | null {
  return requests.find((r) => r.status === 'PENDING' || r.status === 'ACCEPTED') ?? null;
}
