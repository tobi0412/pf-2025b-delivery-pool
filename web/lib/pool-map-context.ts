import { apiFetch } from "@/lib/api-client"

export type PoolMapLocalePin = {
  label: string
  latitude: number
  longitude: number
  is_own: boolean
}

export type PoolMapStopPin = {
  label: string
  latitude: number
  longitude: number
  kind: "pickup" | "delivery"
  is_own: boolean
  status: string
}

export type PoolMapRiderOrder = {
  order_id: number
  status: "ASSIGNED" | "IN_TRAVEL" | string
  business_id: number
  business_latitude: number
  business_longitude: number
  destination_latitude: number
  destination_longitude: number
  is_own: boolean
}

export type PoolMapRiderRoute = {
  rider_id: number
  latitude: number
  longitude: number
  orders: PoolMapRiderOrder[]
}

export type PoolMapContext = {
  pool_id: number
  locale_pins: PoolMapLocalePin[]
  stop_pins: PoolMapStopPin[]
  rider_routes?: PoolMapRiderRoute[]
}

export async function fetchPoolMapContext(
  apiBaseUrl: string,
  poolId: number,
): Promise<PoolMapContext | null> {
  const res = await apiFetch(`/api/pools/${poolId}/map-context`, {}, { baseUrl: apiBaseUrl })
  if (!res.ok) return null
  return res.json()
}
