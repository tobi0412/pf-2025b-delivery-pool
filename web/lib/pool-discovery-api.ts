export type PoolDiscoveryCard = {
  pool_id: number
  name: string
  distance_meters: number
  operation_radius_meters: number
  hourly_rate: number | null
  member_counts: { riders: number; businesses: number }
  capacity: {
    max_riders: number | null
    max_businesses: number | null
    riders_open: number | null
    businesses_open: number | null
  }
  open_for_requests: boolean
  has_capacity: boolean
  my_request?: { id: number; status: string; created_at: string } | null
}

export type PoolJoinRequest = {
  id: number
  pool_id: number
  pool_name: string
  requester_type: string
  requester_id: number | null
  requester_name: string | null
  status: string
  message: string | null
  rejection_reason: string | null
  distance_meters: number | null
  created_at: string
  resolved_at: string | null
  expires_at: string | null
}

export function formatDiscoveryDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(1)} km`
}

export async function discoverPools(
  authFetch: (path: string, init?: RequestInit) => Promise<Response>,
  businessId?: number
): Promise<PoolDiscoveryCard[]> {
  const qs = businessId != null ? `?business_id=${businessId}` : ""
  const res = await authFetch(`/api/pools/discover/me${qs}`)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function createJoinRequest(
  authFetch: (path: string, init?: RequestInit) => Promise<Response>,
  poolId: number,
  body: { message?: string; terms_version: string; terms_accepted: boolean; business_id?: number }
): Promise<PoolJoinRequest> {
  const res = await authFetch(`/api/pools/${poolId}/join-requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function listPoolJoinRequests(
  authFetch: (path: string, init?: RequestInit) => Promise<Response>,
  poolId: number
): Promise<PoolJoinRequest[]> {
  const res = await authFetch(`/api/pools/${poolId}/join-requests`)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function resolveJoinRequest(
  authFetch: (path: string, init?: RequestInit) => Promise<Response>,
  poolId: number,
  requestId: number,
  body: { status: "APPROVED" | "REJECTED"; rejection_reason?: string }
): Promise<PoolJoinRequest> {
  const res = await authFetch(`/api/pools/${poolId}/join-requests/${requestId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}
