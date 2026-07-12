"use client"

import { useEffect, useMemo, useReducer, useRef, useState } from "react"
import { Map as MapComponent, type MapLocation, type Route } from "@/components/Map"
import { apiFetch } from "@/lib/api-client"
import { latLonTupleFromStored } from "@/lib/lat-lon"
import { persistResolvedMapPositionIfNeeded } from "@/lib/persist-geocoded-coords"
import { fetchPoolMapContext, type PoolMapContext, type PoolMapRiderRoute } from "@/lib/pool-map-context"
import { isOrderVisibleOnMap } from "@/lib/order-map-visibility"
import { resolveMapPositionWithOptionalGeocode } from "@/lib/resolve-map-position"
import { cn } from "@/lib/utils"
import {
  buildRiderRoutePaint,
  type RiderRouteOrderInput,
} from "@/lib/rider-route-plan"
import {
  initialMapViewDataState,
  initialMapViewLoadState,
  mapViewDataReducer,
  mapViewLoadReducer,
} from "@/components/map-view-state"

const GEOAPIFY_API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || ""

type OrderStatus =
  | "PENDING"
  | "READY"
  | "ASSIGNED"
  | "IN_TRAVEL"
  | "RETURNING"
  | "AWAITING_ADDRESS_FIX"
  | "AWAITING_MERCHANT_REMEDIATION"
  | "AWAITING_MERCHANT_CLOSED_CONFIRM"
  | "DELIVERED"
  | "CANCELLED"

interface Business {
  id: number
  name: string
  address: string
  latitude?: number | null
  longitude?: number | null
  pool_id?: number | null
}

interface Order {
  id: number
  description: string
  destination_address: string
  destination_latitude?: number | null
  destination_longitude?: number | null
  status: OrderStatus
  business: Business
  rider: { id: number; name: string } | null
  amount: number
  creation_date: string
  notes: string | null
  client_phone?: string
  estimated_ready_time?: string | null
  payment_method?: string
}

type VehicleType = "BIKE" | "MOTORCYCLE" | "CAR"

interface Rider {
  id: number
  first_name: string
  surname: string
  email: string
  phone: string
  identification: string
  type: VehicleType
  license_plate: string
  on_shift?: boolean
  active: boolean
  latitude?: number | null
  longitude?: number | null
  pool_id?: number | null
}

interface MapViewProps {
  apiBaseUrl: string
  selectedBusinessId?: number
  poolId?: number | null
  refreshKey?: number
  fillContainer?: boolean
  /** Si vienen del panel, evita otro GET /api/businesses + /api/orders (contención del pool). */
  seedBusinesses?: Business[]
  seedOrders?: Order[]
}

function averageCenter(locations: MapLocation[]): [number, number] | undefined {
  if (locations.length === 0) return undefined
  return [
    locations.reduce((sum, loc) => sum + loc.position[0], 0) / locations.length,
    locations.reduce((sum, loc) => sum + loc.position[1], 0) / locations.length,
  ]
}

async function getRoute(
  from: [number, number],
  to: [number, number],
  apiKey: string,
): Promise<[number, number][] | null> {
  try {
    const waypoints = `${from[0]},${from[1]}|${to[0]},${to[1]}`
    const url = `https://api.geoapify.com/v1/routing?waypoints=${waypoints}&mode=drive&apiKey=${apiKey}`
    const response = await fetch(url)
    if (!response.ok) return null

    const data = await response.json()
    const coordinates = data.features?.[0]?.geometry?.coordinates
    if (!coordinates || !Array.isArray(coordinates) || coordinates.length === 0) return null

    let routeCoordinates: [number, number][] = []
    if (typeof coordinates[0]?.[0] === "number" && typeof coordinates[0]?.[1] === "number") {
      routeCoordinates = coordinates.filter(
        (coord: unknown): coord is [number, number] =>
          Array.isArray(coord) && typeof coord[0] === "number" && typeof coord[1] === "number",
      )
    } else if (Array.isArray(coordinates[0]?.[0])) {
      routeCoordinates = coordinates.flat().filter(
        (coord: unknown): coord is [number, number] =>
          Array.isArray(coord) && typeof coord[0] === "number" && typeof coord[1] === "number",
      )
    }

    if (routeCoordinates.length < 2) return null
    return routeCoordinates.map(([lon, lat]) => [lat, lon] as [number, number])
  } catch (error) {
    console.error("Error obteniendo ruta:", error)
    return null
  }
}

function overlayFromContext(
  ctx: PoolMapContext | null,
  options?: { omitAssignedStops?: boolean },
): MapLocation[] {
  if (!ctx) return []
  const overlay: MapLocation[] = []
  let seq = 0
  for (const pin of ctx.locale_pins) {
    if (pin.is_own) continue
    overlay.push({
      id: -(++seq),
      name: `Local ${pin.label}`,
      address: "",
      position: [pin.latitude, pin.longitude],
      type: "poolLocale",
      stopLabel: pin.label,
    })
  }
  for (const pin of ctx.stop_pins) {
    if (pin.is_own) continue
    if (
      options?.omitAssignedStops &&
      (pin.status === "ASSIGNED" || pin.status === "IN_TRAVEL")
    ) {
      continue
    }
    overlay.push({
      id: -(++seq),
      name: `Parada ${pin.label}`,
      address: "",
      position: [pin.latitude, pin.longitude],
      type: "poolStop",
      stopLabel: pin.label,
      stopKind: pin.kind,
      status: pin.status,
    })
  }
  return overlay
}

function businessToLocation(business: Business, position: [number, number]): MapLocation {
  return {
    id: business.id,
    name: business.name,
    address: business.address,
    position,
    type: "business",
  }
}

function orderToLocation(order: Order, position: [number, number]): MapLocation {
  return {
    id: order.id,
    name: `Orden #${order.id}`,
    address: order.destination_address,
    position,
    type: "order",
    status: order.status,
    description: order.description,
    amount: order.amount,
    businessId: order.business.id,
    assignedRiderId: order.rider?.id,
    clientPhone: order.client_phone,
    estimatedReadyTime: order.estimated_ready_time,
    paymentMethod: order.payment_method,
  }
}

function mapRidersOnShift(riders: Rider[], effectivePoolId: number | null): MapLocation[] {
  return riders
    .filter((rider) => {
      if (!rider.on_shift) return false
      if (rider.latitude == null || rider.longitude == null) return false
      if (effectivePoolId != null && effectivePoolId > 0) {
        return rider.pool_id === effectivePoolId
      }
      return true
    })
    .map((rider) => ({
      id: rider.id,
      name: `${rider.first_name} ${rider.surname}`,
      address: `Patente: ${rider.license_plate}`,
      position: [rider.latitude!, rider.longitude!] as [number, number],
      type: "rider" as const,
      vehicleType: rider.type,
      on_shift: rider.on_shift,
    }))
}

/** Rutas + pins: prioriza rider_routes del pool (todos los locales), fallback a seeds. */
function buildRiderRouteOverlay(
  businessLocations: MapLocation[],
  orderLocations: MapLocation[],
  riderLocations: MapLocation[],
  poolRiderRoutes?: PoolMapRiderRoute[] | null,
): { routes: Route[]; stopPins: MapLocation[]; coveredOrderIds: Set<number>; coveredBusinessIds: Set<number> } {
  const routes: Route[] = []
  const stopPins: MapLocation[] = []
  const coveredOrderIds = new Set<number>()
  const coveredBusinessIds = new Set<number>()

  const paintOne = (riderId: number, riderPosition: [number, number], inputs: RiderRouteOrderInput[]) => {
    if (inputs.length === 0) return
    const paint = buildRiderRoutePaint(riderId, riderPosition, inputs)
    for (const seg of paint.routes) routes.push(seg)
    for (const pin of paint.stopPins) {
      const orderLabel = pin.orderIds.map((id) => `#${id}`).join(", ")
      stopPins.push({
        id: pin.id,
        name:
          pin.kind === "pickup"
            ? `${pin.sequence}. Retiro ${orderLabel}`
            : `${pin.sequence}. Entrega ${orderLabel}`,
        address: pin.kind === "pickup" ? "Local" : "Destino",
        position: pin.position,
        type: "poolStop",
        stopLabel: String(pin.sequence),
        stopKind: pin.kind,
        businessId: pin.businessId,
        assignedRiderId: pin.riderId,
      })
    }
    for (const id of paint.coveredOrderIds) coveredOrderIds.add(id)
    for (const id of paint.coveredBusinessIds) coveredBusinessIds.add(id)
  }

  if (poolRiderRoutes && poolRiderRoutes.length > 0) {
    for (const route of poolRiderRoutes) {
      const inputs: RiderRouteOrderInput[] = []
      for (const o of route.orders) {
        if (o.status !== "ASSIGNED" && o.status !== "IN_TRAVEL") continue
        inputs.push({
          id: o.order_id,
          status: o.status === "IN_TRAVEL" ? "IN_TRAVEL" : "ASSIGNED",
          businessId: o.business_id,
          businessPosition: [o.business_latitude, o.business_longitude],
          destinationPosition: [o.destination_latitude, o.destination_longitude],
        })
      }
      paintOne(route.rider_id, [route.latitude, route.longitude], inputs)
    }
    return { routes, stopPins, coveredOrderIds, coveredBusinessIds }
  }

  const ordersByRider = new Map<number, MapLocation[]>()
  for (const order of orderLocations) {
    if (order.assignedRiderId && (order.status === "ASSIGNED" || order.status === "IN_TRAVEL")) {
      const list = ordersByRider.get(order.assignedRiderId) ?? []
      list.push(order)
      ordersByRider.set(order.assignedRiderId, list)
    }
  }

  const businessById = new Map(businessLocations.map((b) => [b.id, b]))
  for (const [riderId, orders] of ordersByRider.entries()) {
    const rider = riderLocations.find((r) => r.id === riderId)
    if (!rider) continue

    const inputs: RiderRouteOrderInput[] = []
    for (const order of orders) {
      if (order.status !== "ASSIGNED" && order.status !== "IN_TRAVEL") continue
      const businessId = order.businessId
      if (businessId == null) continue
      const business = businessById.get(businessId)
      if (!business) continue
      inputs.push({
        id: order.id,
        status: order.status,
        businessId,
        businessPosition: business.position,
        destinationPosition: order.position,
      })
    }
    paintOne(riderId, rider.position, inputs)
  }

  return { routes, stopPins, coveredOrderIds, coveredBusinessIds }
}

async function enrichRoutesWithGeoapify(
  stubs: Route[],
  apiKey: string,
  isCancelled: () => boolean,
): Promise<Route[]> {
  if (stubs.length === 0) return []
  const enriched = await Promise.all(
    stubs.map(async (stub) => {
      const positions = await getRoute(stub.from, stub.to, apiKey)
      if (isCancelled()) return null
      if (positions && positions.length > 0) {
        return { ...stub, positions }
      }
      return null
    }),
  )
  if (isCancelled()) return []
  return enriched.filter((route): route is Route => route !== null)
}

export function MapView({
  apiBaseUrl,
  selectedBusinessId,
  poolId,
  refreshKey,
  fillContainer = false,
  seedBusinesses,
  seedOrders,
}: MapViewProps) {
  const [loadState, dispatchLoad] = useReducer(mapViewLoadReducer, initialMapViewLoadState)
  const [mapData, dispatchMapData] = useReducer(mapViewDataReducer, initialMapViewDataState)
  const { refreshing, hasLoadedOnce, error } = loadState
  const hasLoadedOnceRef = useRef(hasLoadedOnce)
  hasLoadedOnceRef.current = hasLoadedOnce
  const [showRefreshChip, setShowRefreshChip] = useState(false)
  const {
    businessLocations,
    orderLocations,
    poolOverlayLocations,
    riderLocations,
    routes,
    mapCenter,
    mapZoom,
  } = mapData

  const seedFingerprint = useMemo(() => {
    const orders = (seedOrders ?? [])
      .map(
        (o) =>
          `${o.id}:${o.status}:${o.rider?.id ?? ""}:${o.destination_latitude ?? ""}:${o.destination_longitude ?? ""}`,
      )
      .join("|")
    const businesses = (seedBusinesses ?? [])
      .map((b) => `${b.id}:${b.latitude ?? ""}:${b.longitude ?? ""}:${b.pool_id ?? ""}`)
      .join("|")
    return `${businesses}#${orders}`
  }, [seedOrders, seedBusinesses])

  const seedBusinessesRef = useRef(seedBusinesses)
  const seedOrdersRef = useRef(seedOrders)
  seedBusinessesRef.current = seedBusinesses
  seedOrdersRef.current = seedOrders

  useEffect(() => {
    if (!refreshing) {
      setShowRefreshChip(false)
      return
    }
    const timer = window.setTimeout(() => setShowRefreshChip(true), 900)
    return () => window.clearTimeout(timer)
  }, [refreshing])

  useEffect(() => {
    if (!GEOAPIFY_API_KEY) {
      dispatchLoad({
        type: "refresh_error",
        error: "NEXT_PUBLIC_GEOAPIFY_API_KEY no está configurada",
        keepMap: false,
      })
      return
    }

    let cancelled = false
    const isCancelled = () => cancelled
    const keepMap = hasLoadedOnceRef.current

    const paintPins = (
      next: {
        businessLocations: MapLocation[]
        orderLocations: MapLocation[]
        poolOverlayLocations: MapLocation[]
        riderLocations: MapLocation[]
      },
      options?: { clearRoutes?: boolean; recenter?: boolean },
    ) => {
      const allForCenter = [
        ...next.businessLocations,
        ...next.orderLocations,
        ...next.poolOverlayLocations,
        ...next.riderLocations,
      ]
      const shouldRecenter = options?.recenter && !hasLoadedOnceRef.current && allForCenter.length > 0
      dispatchMapData({
        type: "set_pins",
        payload: {
          ...next,
          clearRoutes: options?.clearRoutes,
          ...(shouldRecenter
            ? { mapCenter: averageCenter(allForCenter), mapZoom: 12 }
            : {}),
        },
      })
    }

    const initializeMap = async () => {
      try {
        dispatchLoad({ type: "refresh_start" })

        const contextPromise =
          poolId != null && poolId > 0 ? fetchPoolMapContext(apiBaseUrl, poolId) : null

        // Riders es el endpoint más lento: no bloquear el primer paint.
        const ridersPromise = apiFetch("/api/riders/on-shift", {}, { baseUrl: apiBaseUrl }).then(
          async (res) => {
            if (!res.ok) {
              // Fallback si on-shift no está disponible para el rol.
              const all = await apiFetch("/api/riders", {}, { baseUrl: apiBaseUrl })
              if (!all.ok) throw new Error("Error fetching riders")
              return (await all.json()) as Rider[]
            }
            return (await res.json()) as Rider[]
          },
        )

        let businessesData: Business[]
        let ordersData: Order[]
        const seededBusinesses = seedBusinessesRef.current
        const seededOrders = seedOrdersRef.current
        if (seededBusinesses && seededOrders) {
          businessesData = seededBusinesses
          ordersData = seededOrders.filter((order) => isOrderVisibleOnMap(order.status))
        } else {
          const [businessesRes, ordersRes] = await Promise.all([
            apiFetch("/api/businesses", {}, { baseUrl: apiBaseUrl }),
            apiFetch("/api/orders", {}, { baseUrl: apiBaseUrl }),
          ])
          if (cancelled) return

          if (!businessesRes.ok) throw new Error("Error fetching businesses")
          if (!ordersRes.ok) throw new Error("Error fetching orders")

          businessesData = await businessesRes.json()
          ordersData = ((await ordersRes.json()) as Order[]).filter((order) =>
            isOrderVisibleOnMap(order.status),
          )
        }
        if (cancelled) return

        const effectivePoolId =
          poolId ??
          businessesData.find((b) => b.id === selectedBusinessId)?.pool_id ??
          businessesData.find((b) => b.pool_id != null)?.pool_id ??
          null

        const overlayPromise =
          contextPromise ??
          (effectivePoolId != null && effectivePoolId > 0
            ? fetchPoolMapContext(apiBaseUrl, effectivePoolId)
            : Promise.resolve(null))

        const businessStored: MapLocation[] = []
        const businessesNeedingGeocode: Business[] = []
        for (const business of businessesData) {
          const stored = latLonTupleFromStored(business.latitude, business.longitude)
          if (stored) businessStored.push(businessToLocation(business, stored))
          else businessesNeedingGeocode.push(business)
        }

        const orderStored: MapLocation[] = []
        const ordersNeedingGeocode: Order[] = []
        for (const order of ordersData) {
          const stored = latLonTupleFromStored(order.destination_latitude, order.destination_longitude)
          if (stored) orderStored.push(orderToLocation(order, stored))
          else ordersNeedingGeocode.push(order)
        }

        // Primera carga: pins rápidos. Updates: no vaciar rutas (evita parpadeo).
        if (!keepMap) {
          paintPins(
            {
              businessLocations: businessStored,
              orderLocations: orderStored,
              poolOverlayLocations: [],
              riderLocations: [],
            },
            { clearRoutes: true, recenter: true },
          )
          if (businessStored.length + orderStored.length > 0) {
            dispatchLoad({ type: "refresh_success" })
          }
        }

        const [ridersData, overlayCtx, businessGeocoded, orderGeocoded] = await Promise.all([
          ridersPromise,
          overlayPromise,
          Promise.all(
            businessesNeedingGeocode.map(async (business) => {
              const resolved = await resolveMapPositionWithOptionalGeocode({
                address: business.address,
                latitude: business.latitude,
                longitude: business.longitude,
                apiKey: GEOAPIFY_API_KEY,
              })
              if (!resolved) return null
              await persistResolvedMapPositionIfNeeded(apiBaseUrl, "business", business.id, resolved)
              return businessToLocation(business, resolved.coords)
            }),
          ),
          Promise.all(
            ordersNeedingGeocode.map(async (order) => {
              const resolved = await resolveMapPositionWithOptionalGeocode({
                address: order.destination_address,
                latitude: order.destination_latitude,
                longitude: order.destination_longitude,
                apiKey: GEOAPIFY_API_KEY,
              })
              if (!resolved) return null
              await persistResolvedMapPositionIfNeeded(apiBaseUrl, "order", order.id, resolved)
              return orderToLocation(order, resolved.coords)
            }),
          ),
        ])
        if (cancelled) return

        const riderLocationsNext = mapRidersOnShift(ridersData, effectivePoolId)
        // Completar motos desde map-context (recorrido completo del pool).
        for (const route of overlayCtx?.rider_routes ?? []) {
          if (riderLocationsNext.some((r) => r.id === route.rider_id)) continue
          riderLocationsNext.push({
            id: route.rider_id,
            name: `Repartidor #${route.rider_id}`,
            address: "",
            position: [route.latitude, route.longitude],
            type: "rider",
            on_shift: true,
          })
        }
        const overlay = overlayFromContext(overlayCtx, {
          omitAssignedStops: (overlayCtx?.rider_routes?.length ?? 0) > 0,
        })
        const businessLocationsNext = [
          ...businessStored,
          ...businessGeocoded.filter((loc): loc is MapLocation => loc !== null),
        ]
        const orderLocationsNext = [
          ...orderStored,
          ...orderGeocoded.filter((loc): loc is MapLocation => loc !== null),
        ]

        const riderPaint = buildRiderRouteOverlay(
          businessLocationsNext,
          orderLocationsNext,
          riderLocationsNext,
          overlayCtx?.rider_routes,
        )

        // Misma idea que mobile: paradas del plan (numeradas) + moto; no duplicar
        // destino/comercio ya cubiertos por esas paradas.
        const businessesForMap = businessLocationsNext.filter(
          (b) => !riderPaint.coveredBusinessIds.has(b.id),
        )
        const ordersForMap = orderLocationsNext.filter(
          (o) => !riderPaint.coveredOrderIds.has(o.id),
        )
        const poolOverlayNext = [...overlay, ...riderPaint.stopPins]
        const stubs = riderPaint.routes
        if (cancelled) return

        const pinsPayload = {
          businessLocations: businessesForMap,
          orderLocations: ordersForMap,
          poolOverlayLocations: poolOverlayNext,
          riderLocations: riderLocationsNext,
        }

        // Actualizar pins sin tocar rutas en refrescos (evita parpadeo de líneas rectas).
        if (keepMap) {
          dispatchMapData({ type: "set_pins", payload: pinsPayload })
        } else {
          dispatchMapData({
            type: "set_data",
            payload: { ...pinsPayload, routes: [] },
          })
        }
        dispatchLoad({ type: "refresh_success" })

        const enrichedRoutes = await enrichRoutesWithGeoapify(stubs, GEOAPIFY_API_KEY, isCancelled)
        if (!cancelled) {
          dispatchMapData({ type: "set_routes", routes: enrichedRoutes })
        }
      } catch (err) {
        if (cancelled) return
        const errorMessage = err instanceof Error ? err.message : "Error cargando datos del mapa"
        console.error("[MapView] Error:", err)
        dispatchLoad({
          type: "refresh_error",
          error: errorMessage,
          keepMap: hasLoadedOnceRef.current,
        })
      }
    }

    void initializeMap()
    return () => {
      cancelled = true
    }
  }, [apiBaseUrl, refreshKey, poolId, selectedBusinessId, seedFingerprint])

  const stateHeightClass = fillContainer ? "h-full min-h-[12rem]" : "h-[600px]"

  if (!GEOAPIFY_API_KEY) {
    return (
      <div className={cn("flex items-center justify-center bg-muted/20 rounded-lg", stateHeightClass)}>
        <div className="text-center p-8">
          <p className="text-destructive font-semibold mb-2">Error</p>
          <p className="text-muted-foreground text-sm">
            {error ?? "NEXT_PUBLIC_GEOAPIFY_API_KEY no está configurada"}
          </p>
        </div>
      </div>
    )
  }

  const allLocations = [
    ...businessLocations,
    ...orderLocations,
    ...poolOverlayLocations,
    ...riderLocations,
  ]

  const legend = (
      <div className="flex shrink-0 flex-wrap gap-3 px-1 pt-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-violet-600 border border-white shadow" />
          Moto
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-amber-600 border border-white shadow" />
          Retiro (nº de parada)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-violet-600 border border-white shadow" />
          Entrega (nº de parada)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-4 rounded-sm bg-indigo-600" />
          1ª pata del recorrido
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-4 rounded-sm bg-emerald-500" />
          Siguientes patas
        </span>
        {poolOverlayLocations.some((p) => p.type === "poolLocale") ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full bg-slate-500 border border-white shadow" />
            L* = otro local del pool
          </span>
        ) : null}
      </div>
    )

  const statusChip =
    (showRefreshChip && refreshing) || error ? (
      <div className="pointer-events-none absolute right-3 top-3 z-[1000]">
        {showRefreshChip && refreshing ? (
          <div className="flex items-center gap-2 rounded-md border border-border/60 bg-background/90 px-2.5 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur-sm">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            Actualizando…
          </div>
        ) : error ? (
          <div className="rounded-md border border-destructive/30 bg-background/90 px-2.5 py-1.5 text-xs text-destructive shadow-sm backdrop-blur-sm">
            {hasLoadedOnce ? "No se pudo actualizar el mapa" : error}
          </div>
        ) : null}
      </div>
    ) : null

  const mapBlock = (
    <div className={cn("relative", fillContainer ? "h-full min-h-0" : undefined)}>
      <MapComponent
        apiKey={GEOAPIFY_API_KEY}
        center={mapCenter}
        zoom={mapZoom}
        locations={allLocations}
        routes={routes}
        height={fillContainer ? "100%" : "600px"}
        className={fillContainer ? "h-full" : undefined}
        selectedBusinessId={selectedBusinessId}
      />
      {statusChip}
    </div>
  )

  if (fillContainer) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="min-h-0 flex-1">{mapBlock}</div>
        {legend}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {mapBlock}
      {legend}
    </div>
  )
}
