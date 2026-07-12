/**
 * Secuencia óptima de paradas del rider (misma idea que mobile/src/utils/rider-route-plan.ts):
 * minimiza distancia con precedencia retiro → entrega.
 */

export type LatLon = [number, number]

export type RiderRouteStopKind = "pickup" | "delivery"

export type RiderRouteStop = {
  kind: RiderRouteStopKind
  position: LatLon
  orderIds: number[]
  businessId: number
}

export type RiderRouteOrderInput = {
  id: number
  status: "ASSIGNED" | "IN_TRAVEL"
  businessId: number
  businessPosition: LatLon
  destinationPosition: LatLon
}

function haversineMeters(from: LatLon, to: LatLon): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180
  const dLat = toRad(to[0] - from[0])
  const dLon = toRad(to[1] - from[1])
  const lat1 = toRad(from[0])
  const lat2 = toRad(to[0])
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(h))
}

type PickupGroup = {
  businessId: number
  orderIds: number[]
  position: LatLon
}

type DeliveryJob = {
  orderId: number
  businessId: number
  position: LatLon
}

type SearchState = {
  cursor: LatLon | null
  pendingPickups: PickupGroup[]
  deliverable: DeliveryJob[]
  path: RiderRouteStop[]
  cost: number
}

function resolveOrigin(riderPosition: LatLon | null, deliverable: DeliveryJob[]): LatLon | null {
  if (riderPosition) return riderPosition
  if (deliverable.length === 0) return null
  const lat = deliverable.reduce((s, d) => s + d.position[0], 0) / deliverable.length
  const lon = deliverable.reduce((s, d) => s + d.position[1], 0) / deliverable.length
  return [lat, lon]
}

/**
 * Devuelve paradas ordenadas para un rider (GPS + pedidos activos).
 */
export function buildOptimizedRiderStops(
  riderPosition: LatLon | null,
  orders: RiderRouteOrderInput[],
): RiderRouteStop[] {
  const byBusiness = new Map<number, RiderRouteOrderInput[]>()
  for (const o of orders) {
    if (o.status !== "ASSIGNED") continue
    const list = byBusiness.get(o.businessId) ?? []
    list.push(o)
    byBusiness.set(o.businessId, list)
  }

  const pendingPickups: PickupGroup[] = []
  for (const [businessId, group] of byBusiness) {
    pendingPickups.push({
      businessId,
      orderIds: group.map((o) => o.id),
      position: group[0].businessPosition,
    })
  }

  const deliverable: DeliveryJob[] = []
  for (const o of orders) {
    if (o.status !== "IN_TRAVEL") continue
    deliverable.push({
      orderId: o.id,
      businessId: o.businessId,
      position: o.destinationPosition,
    })
  }

  if (pendingPickups.length === 0 && deliverable.length === 0) return []

  const origin = resolveOrigin(riderPosition, deliverable)
  const destByOrderId = new Map(orders.map((o) => [o.id, o.destinationPosition] as const))

  let bestPath: RiderRouteStop[] | null = null
  let bestCost = Number.POSITIVE_INFINITY

  const search = (state: SearchState) => {
    if (state.pendingPickups.length === 0 && state.deliverable.length === 0) {
      if (state.cost < bestCost) {
        bestCost = state.cost
        bestPath = state.path
      }
      return
    }
    if (state.cost >= bestCost) return

    for (let i = 0; i < state.pendingPickups.length; i++) {
      const group = state.pendingPickups[i]
      const stepCost = state.cursor ? haversineMeters(state.cursor, group.position) : 0
      const nextCost = state.cost + stepCost
      if (nextCost >= bestCost) continue

      const newlyDeliverable: DeliveryJob[] = []
      for (const orderId of group.orderIds) {
        const dest = destByOrderId.get(orderId)
        if (!dest) continue
        newlyDeliverable.push({
          orderId,
          businessId: group.businessId,
          position: dest,
        })
      }

      search({
        cursor: group.position,
        pendingPickups: state.pendingPickups.filter((_, idx) => idx !== i),
        deliverable: [...state.deliverable, ...newlyDeliverable],
        path: [
          ...state.path,
          {
            kind: "pickup",
            position: group.position,
            orderIds: group.orderIds,
            businessId: group.businessId,
          },
        ],
        cost: nextCost,
      })
    }

    for (let i = 0; i < state.deliverable.length; i++) {
      const job = state.deliverable[i]
      const stepCost = state.cursor ? haversineMeters(state.cursor, job.position) : 0
      const nextCost = state.cost + stepCost
      if (nextCost >= bestCost) continue

      search({
        cursor: job.position,
        pendingPickups: state.pendingPickups,
        deliverable: state.deliverable.filter((_, idx) => idx !== i),
        path: [
          ...state.path,
          {
            kind: "delivery",
            position: job.position,
            orderIds: [job.orderId],
            businessId: job.businessId,
          },
        ],
        cost: nextCost,
      })
    }
  }

  search({
    cursor: origin,
    pendingPickups,
    deliverable,
    path: [],
    cost: 0,
  })

  return bestPath ?? []
}

export function stopsToRouteSegments(
  riderPosition: LatLon | null,
  stops: RiderRouteStop[],
  color: string,
): { from: LatLon; to: LatLon; color: string; weight: number; dashArray?: string }[] {
  const segments: {
    from: LatLon
    to: LatLon
    color: string
    weight: number
    dashArray?: string
  }[] = []
  let cursor = riderPosition
  for (let i = 0; i < stops.length; i++) {
    const stop = stops[i]
    if (cursor) {
      segments.push({
        from: cursor,
        to: stop.position,
        color,
        weight: i === 0 ? 5 : 4,
        dashArray: stop.kind === "pickup" ? "8, 6" : undefined,
      })
    }
    cursor = stop.position
  }
  return segments
}
