"use client"

import type React from "react"
import { useEffect, useState } from "react"
import { Map as MapComponent, type MapLocation, type Route } from "@/components/Map"
import { apiFetch } from "@/lib/api-client"
import { persistResolvedMapPositionIfNeeded } from "@/lib/persist-geocoded-coords"
import { fetchPoolMapContext } from "@/lib/pool-map-context"
import { isOrderVisibleOnMap } from "@/lib/order-map-visibility"
import { resolveMapPositionWithOptionalGeocode } from "@/lib/resolve-map-position"
import { cn } from "@/lib/utils"

// Geoapify API Key - puede configurarse mediante variable de entorno
const GEOAPIFY_API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || ""

type OrderStatus = "PENDING" | "READY" | "ASSIGNED" | "IN_TRAVEL" | "DELIVERED" | "CANCELLED"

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
}

// Función para asignar un color único a cada rider
const getRiderColor = (riderId: number): string => {
  // Paleta de colores vibrantes y distintos
  const colors = [
    "#3b82f6", // Azul
    "#ef4444", // Rojo
    "#10b981", // Verde
    "#f59e0b", // Ámbar
    "#8b5cf6", // Púrpura
    "#ec4899", // Rosa
    "#06b6d4", // Cyan
    "#84cc16", // Lima
    "#f97316", // Naranja
    "#6366f1", // Índigo
    "#14b8a6", // Teal
    "#a855f7", // Violeta
    "#eab308", // Amarillo
    "#22c55e", // Verde esmeralda
    "#f43f5e", // Rosa oscuro
    "#0ea5e9", // Cielo
  ]
  
  // Usar módulo para asignar color de manera consistente
  return colors[riderId % colors.length]
}

// Función para obtener ruta entre dos puntos usando Geoapify
async function getRoute(from: [number, number], to: [number, number], apiKey: string): Promise<[number, number][] | null> {
  try {
    // Formato para Geoapify: lat,lon|lat,lon
    const waypoints = `${from[0]},${from[1]}|${to[0]},${to[1]}`
    const url = `https://api.geoapify.com/v1/routing?waypoints=${waypoints}&mode=drive&apiKey=${apiKey}`
    
    const response = await fetch(url)
    
    if (!response.ok) {
      console.error("Error en respuesta de routing:", response.status)
      return null
    }
    
    const data = await response.json()

    if (data.features && data.features.length > 0) {
      const feature = data.features[0]
      const coordinates = feature.geometry?.coordinates
      
      if (!coordinates || !Array.isArray(coordinates) || coordinates.length === 0) {
        return null
      }
      
      let routeCoordinates: [number, number][] = []
      
      if (Array.isArray(coordinates)) {
        if (coordinates.length > 0 && Array.isArray(coordinates[0])) {
          if (typeof coordinates[0][0] === 'number' && typeof coordinates[0][1] === 'number') {
            routeCoordinates = coordinates.map((coord: any) => {
              if (Array.isArray(coord) && coord.length >= 2 && 
                  typeof coord[0] === 'number' && typeof coord[1] === 'number') {
                return [coord[0], coord[1]] as [number, number]
              }
              return null
            }).filter((coord): coord is [number, number] => coord !== null)
          } else if (Array.isArray(coordinates[0][0])) {
            routeCoordinates = coordinates.flat().map((coord: any) => {
              if (Array.isArray(coord) && coord.length >= 2 && 
                  typeof coord[0] === 'number' && typeof coord[1] === 'number') {
                return [coord[0], coord[1]] as [number, number]
              }
              return null
            }).filter((coord): coord is [number, number] => coord !== null)
          }
        }
      }
      
      if (routeCoordinates.length < 2) {
        return null
      }
      
      // Convertir de [lon, lat] (GeoJSON) a [lat, lon] (Leaflet)
      const routePositions = routeCoordinates.map((coord: [number, number]) => [coord[1], coord[0]] as [number, number])
      return routePositions
    }
    
    return null
  } catch (error) {
    console.error("Error obteniendo ruta:", error)
    return null
  }
}

export function MapView({
  apiBaseUrl,
  selectedBusinessId,
  poolId,
  refreshKey,
  fillContainer = false,
}: MapViewProps) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [businessLocations, setBusinessLocations] = useState<MapLocation[]>([])
  const [orderLocations, setOrderLocations] = useState<MapLocation[]>([])
  const [poolOverlayLocations, setPoolOverlayLocations] = useState<MapLocation[]>([])
  const [riderLocations, setRiderLocations] = useState<MapLocation[]>([])
  const [routes, setRoutes] = useState<Route[]>([])
  const [mapCenter, setMapCenter] = useState<[number, number]>([-34.6037, -58.3816]) // Buenos Aires por defecto
  const [mapZoom, setMapZoom] = useState(12)

  useEffect(() => {
    if (!GEOAPIFY_API_KEY) {
      setError("NEXT_PUBLIC_GEOAPIFY_API_KEY no está configurada")
      setLoading(false)
      return
    }

    const initializeMap = async () => {
      try {
        setLoading(true)
        setError(null)

        // Obtener businesses del backend
        const businessesRes = await apiFetch("/api/businesses", {}, { baseUrl: apiBaseUrl })
        if (!businessesRes.ok) {
          throw new Error("Error fetching businesses")
        }
        const businessesData: Business[] = await businessesRes.json()

        // Obtener orders del backend
        const ordersRes = await apiFetch("/api/orders", {}, { baseUrl: apiBaseUrl })
        if (!ordersRes.ok) {
          throw new Error("Error fetching orders")
        }
        const ordersData: Order[] = (await ordersRes.json()).filter((o) =>
          isOrderVisibleOnMap(o.status),
        )

        // Obtener riders del backend
        const ridersRes = await apiFetch("/api/riders", {}, { baseUrl: apiBaseUrl })
        if (!ridersRes.ok) {
          throw new Error("Error fetching riders")
        }
        const ridersData: Rider[] = await ridersRes.json()

        const effectivePoolId =
          poolId ??
          businessesData.find((b) => b.id === selectedBusinessId)?.pool_id ??
          businessesData.find((b) => b.pool_id != null)?.pool_id ??
          null

        let overlay: MapLocation[] = []
        if (effectivePoolId != null && effectivePoolId > 0) {
          const ctx = await fetchPoolMapContext(apiBaseUrl, effectivePoolId)
          if (ctx) {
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
          }
        }
        setPoolOverlayLocations(overlay)

        // API primero; si faltan coordenadas, geocode con caché local (no repetir en cada refresco).
        const businessLocations = (
          await Promise.all(
            businessesData.map(async (business) => {
              const resolved = await resolveMapPositionWithOptionalGeocode({
                address: business.address,
                latitude: business.latitude,
                longitude: business.longitude,
                apiKey: GEOAPIFY_API_KEY,
              })
              if (!resolved) return null
              await persistResolvedMapPositionIfNeeded(apiBaseUrl, "business", business.id, resolved)
              return {
                id: business.id,
                name: business.name,
                address: business.address,
                position: resolved.coords,
                type: "business" as const,
              } as MapLocation
            }),
          )
        ).filter((loc): loc is MapLocation => loc !== null)

        const orderLocations = (
          await Promise.all(
            ordersData.map(async (order) => {
              const resolved = await resolveMapPositionWithOptionalGeocode({
                address: order.destination_address,
                latitude: order.destination_latitude,
                longitude: order.destination_longitude,
                apiKey: GEOAPIFY_API_KEY,
              })
              if (!resolved) return null
              await persistResolvedMapPositionIfNeeded(apiBaseUrl, "order", order.id, resolved)
              return {
                id: order.id,
                name: `Orden #${order.id}`,
                address: order.destination_address,
                position: resolved.coords,
                type: "order" as const,
                status: order.status,
                description: order.description,
                amount: order.amount,
                businessId: order.business.id,
                assignedRiderId: order.rider?.id,
                clientPhone: order.client_phone,
                estimatedReadyTime: order.estimated_ready_time,
                paymentMethod: order.payment_method,
              } as MapLocation
            }),
          )
        ).filter((loc): loc is MapLocation => loc !== null)

        const riderLocations: MapLocation[] = ridersData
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

        setBusinessLocations(businessLocations)
        setOrderLocations(orderLocations)
        setRiderLocations(riderLocations)

        // Agrupar pedidos por rider para optimizar rutas completas
        const ordersByRider = new Map<number, MapLocation[]>()
        
        for (const order of orderLocations) {
          if (order.assignedRiderId && (order.status === "ASSIGNED" || order.status === "IN_TRAVEL")) {
            const riderId = order.assignedRiderId
            if (!ordersByRider.has(riderId)) {
              ordersByRider.set(riderId, [])
            }
            ordersByRider.get(riderId)!.push(order)
          }
        }

        // Función auxiliar para calcular distancia entre dos puntos
        async function getRouteDistance(from: [number, number], to: [number, number], apiKey: string): Promise<number | null> {
          try {
            const waypoints = `${from[0]},${from[1]}|${to[0]},${to[1]}`
            const url = `https://api.geoapify.com/v1/routing?waypoints=${waypoints}&mode=drive&apiKey=${apiKey}`
            const response = await fetch(url)
            
            if (!response.ok) return null
            
            const data = await response.json()
            if (data.features && data.features.length > 0) {
              return data.features[0].properties?.distance || null
            }
            return null
          } catch {
            return null
          }
        }

        // Generar rutas optimizadas para cada rider
        const routePromises: Promise<Route | null>[] = []
        
        for (const [riderId, orders] of ordersByRider.entries()) {
          const rider = riderLocations.find((r) => r.id === riderId)
          if (!rider) continue
          
          const riderColor = getRiderColor(riderId)
          
          // Determinar punto de partida del rider:
          // Si tiene pedidos IN_TRAVEL, usar el destino del más reciente
          // Si solo tiene ASSIGNED, usar su ubicación actual
          let startPoint: [number, number] | null = null
          
          const inTravelOrders = orders.filter((o) => o.status === "IN_TRAVEL")
          if (inTravelOrders.length > 0) {
            // Ordenar por ID descendente (más reciente primero)
            const mostRecent = inTravelOrders.sort((a, b) => b.id - a.id)[0]
            startPoint = mostRecent.position
          } else {
            // Usar ubicación actual del rider
            startPoint = rider.position
          }
          
          if (!startPoint) continue
          
          // Agrupar pedidos por business
          const ordersByBusiness = new Map<number, MapLocation[]>()
          for (const order of orders) {
            const businessId = order.businessId!
            if (!ordersByBusiness.has(businessId)) {
              ordersByBusiness.set(businessId, [])
            }
            ordersByBusiness.get(businessId)!.push(order)
          }
          
          // Para cada business, calcular ruta optimizada
          for (const [businessId, businessOrders] of ordersByBusiness.entries()) {
            const business = businessLocations.find((b) => b.id === businessId)
            if (!business) continue
            
            // Separar pedidos por estado
            const assignedOrders = businessOrders.filter((o) => o.status === "ASSIGNED")
            const inTravelOrders = businessOrders.filter((o) => o.status === "IN_TRAVEL")
            
            // Si hay pedidos ASSIGNED, mostrar ruta: startPoint -> business -> destinos optimizados
            if (assignedOrders.length > 0) {
              // Ruta desde punto de partida al business (si no es que ya está ahí)
              if (startPoint[0] !== business.position[0] || startPoint[1] !== business.position[1]) {
                routePromises.push(
                  getRoute(startPoint, business.position, GEOAPIFY_API_KEY).then((routePositions) => ({
                    from: startPoint!,
                    to: business.position,
                    positions: routePositions && routePositions.length > 0 ? routePositions : undefined,
                    color: riderColor,
                    weight: 4,
                    dashArray: "10, 5", // Línea punteada para indicar que va al local
                  }))
                )
              }
              
              // Ordenar destinos por distancia desde el business (optimización simple)
              // Calcular distancia desde business a cada destino y ordenar
              const destinationsWithDistance = await Promise.all(
                assignedOrders.map(async (order) => {
                  const distance = await getRouteDistance(business.position, order.position, GEOAPIFY_API_KEY)
                  return { order, distance: distance || Infinity }
                })
              )
              
              // Ordenar por distancia
              destinationsWithDistance.sort((a, b) => a.distance - b.distance)
              
              // Generar rutas en secuencia: business -> destino1 -> destino2 -> ...
              let currentPosition = business.position
              
              for (let i = 0; i < destinationsWithDistance.length; i++) {
                const { order } = destinationsWithDistance[i]
                const nextPosition = destinationsWithDistance[i + 1]?.order.position || null
                
                // Ruta desde posición actual al destino del pedido
                routePromises.push(
                  getRoute(currentPosition, order.position, GEOAPIFY_API_KEY).then((routePositions) => ({
                    from: currentPosition,
                    to: order.position,
                    positions: routePositions && routePositions.length > 0 ? routePositions : undefined,
                    color: riderColor,
                    weight: 4,
                    dashArray: i === destinationsWithDistance.length - 1 ? undefined : "5, 5", // Última ruta sólida
                  }))
                )
                
                // Actualizar posición actual para la siguiente ruta
                currentPosition = order.position
              }
            }
            
            // Si hay pedidos IN_TRAVEL, mostrar rutas desde donde están ahora
            for (const order of inTravelOrders) {
              const business = businessLocations.find((b) => b.id === order.businessId)
              if (!business) continue
              
              // Ruta activa: business -> destino (ruta sólida)
              routePromises.push(
                getRoute(business.position, order.position, GEOAPIFY_API_KEY).then((routePositions) => ({
                  from: business.position,
                  to: order.position,
                  positions: routePositions && routePositions.length > 0 ? routePositions : undefined,
                  color: riderColor,
                  weight: 5, // Más gruesa para indicar ruta activa
                }))
              )
            }
          }
        }

        const routes = (await Promise.all(routePromises)).filter((route) => route !== null) as Route[]
        setRoutes(routes)

        // Centrar el mapa en el promedio de las coordenadas
        const allForCenter = [
          ...businessLocations,
          ...orderLocations,
          ...overlay,
          ...riderLocations,
        ]
        if (allForCenter.length > 0) {
          const avgLat = allForCenter.reduce((sum, loc) => sum + loc.position[0], 0) / allForCenter.length
          const avgLon = allForCenter.reduce((sum, loc) => sum + loc.position[1], 0) / allForCenter.length
          setMapCenter([avgLat, avgLon])
          setMapZoom(12)
        }

        setLoading(false)
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "Error cargando datos del mapa"
        console.error("[MapView] Error:", err)
        setError(errorMessage)
        setLoading(false)
      }
    }

    initializeMap()
  }, [apiBaseUrl, refreshKey, poolId, selectedBusinessId])

  const stateHeightClass = fillContainer ? "h-full min-h-[12rem]" : "h-[600px]"

  if (loading) {
    return (
      <div className={cn("flex items-center justify-center bg-muted/20 rounded-lg", stateHeightClass)}>
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando mapa...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={cn("flex items-center justify-center bg-muted/20 rounded-lg", stateHeightClass)}>
        <div className="text-center p-8">
          <p className="text-destructive font-semibold mb-2">Error</p>
          <p className="text-muted-foreground text-sm">{error}</p>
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

  const legend =
    poolOverlayLocations.length > 0 ? (
      <div className="flex shrink-0 flex-wrap gap-3 px-1 pt-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-slate-500 border border-white shadow" />
          L* = otro local del pool
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-amber-600 border border-white shadow" />
          P* retiro
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-violet-600 border border-white shadow" />
          P* entrega
        </span>
      </div>
    ) : null

  if (fillContainer) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="min-h-0 flex-1">
          <MapComponent
            apiKey={GEOAPIFY_API_KEY}
            center={mapCenter}
            zoom={mapZoom}
            locations={allLocations}
            routes={routes}
            height="100%"
            className="h-full"
            selectedBusinessId={selectedBusinessId}
          />
        </div>
        {legend}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <MapComponent
        apiKey={GEOAPIFY_API_KEY}
        center={mapCenter}
        zoom={mapZoom}
        locations={allLocations}
        routes={routes}
        height="600px"
        selectedBusinessId={selectedBusinessId}
      />
      {legend}
    </div>
  )
}

