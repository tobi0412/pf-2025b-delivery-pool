"use client"

import type React from "react"
import { useEffect, useState } from "react"
import { Map, type MapLocation, type Route } from "@/components/Map"

// Geoapify API Key - puede configurarse mediante variable de entorno
const GEOAPIFY_API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || ""

type OrderStatus = "PENDING" | "ASSIGNED" | "IN_TRAVEL" | "DELIVERED" | "CANCELLED"

interface Business {
  id: number
  name: string
  address: string
}

interface Order {
  id: number
  description: string
  destination_address: string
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
  available: boolean
  active: boolean
  latitude?: number | null
  longitude?: number | null
}

interface MapViewProps {
  apiBaseUrl: string
  selectedBusinessId?: number
  refreshKey?: number
}

// Función para geocodificar una dirección usando Geoapify
async function geocodeAddress(address: string, apiKey: string): Promise<[number, number] | null> {
  try {
    const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(address)}&apiKey=${apiKey}`
    const response = await fetch(url)
    
    if (!response.ok) {
      console.error("Error en geocodificación:", response.status)
      return null
    }
    
    const data = await response.json()
    
    if (data.features && data.features.length > 0) {
      const [lon, lat] = data.features[0].geometry.coordinates
      return [lat, lon] // Leaflet usa [lat, lon]
    }
    
    return null
  } catch (error) {
    console.error("Error geocodificando dirección:", error)
    return null
  }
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

export function MapView({ apiBaseUrl, selectedBusinessId, refreshKey }: MapViewProps) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [businessLocations, setBusinessLocations] = useState<MapLocation[]>([])
  const [orderLocations, setOrderLocations] = useState<MapLocation[]>([])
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
        const businessesRes = await fetch(`${apiBaseUrl}/api/businesses`)
        if (!businessesRes.ok) {
          throw new Error("Error fetching businesses")
        }
        const businessesData: Business[] = await businessesRes.json()

        // Obtener orders del backend
        const ordersRes = await fetch(`${apiBaseUrl}/api/orders`)
        if (!ordersRes.ok) {
          throw new Error("Error fetching orders")
        }
        const ordersData: Order[] = await ordersRes.json()

        // Obtener riders del backend
        const ridersRes = await fetch(`${apiBaseUrl}/api/riders`)
        if (!ridersRes.ok) {
          throw new Error("Error fetching riders")
        }
        const ridersData: Rider[] = await ridersRes.json()

        // Geocodificar todas las direcciones de los businesses
        const businessLocationPromises = businessesData.map(async (business) => {
          const position = await geocodeAddress(business.address, GEOAPIFY_API_KEY)
          if (position) {
            return {
              id: business.id,
              name: business.name,
              address: business.address,
              position,
              type: "business" as const,
            } as MapLocation
          }
          return null
        })

        // Geocodificar todas las direcciones de las órdenes
        const orderLocationPromises = ordersData.map(async (order) => {
          const position = await geocodeAddress(order.destination_address, GEOAPIFY_API_KEY)
          if (position) {
            return {
              id: order.id,
              name: `Orden #${order.id}`,
              address: order.destination_address,
              position,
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
          }
          return null
        })

        const businessLocations = (await Promise.all(businessLocationPromises)).filter((loc) => loc !== null) as MapLocation[]
        const orderLocations = (await Promise.all(orderLocationPromises)).filter((loc) => loc !== null) as MapLocation[]

        // Crear ubicaciones de riders desde el backend (solo los que tienen latitud y longitud)
        const riderLocations: MapLocation[] = ridersData
          .filter((rider) => rider.latitude !== null && rider.latitude !== undefined && 
                           rider.longitude !== null && rider.longitude !== undefined)
          .map((rider) => ({
            id: rider.id,
            name: `${rider.first_name} ${rider.surname}`,
            address: `Patente: ${rider.license_plate}`,
            position: [rider.latitude!, rider.longitude!] as [number, number],
            type: "rider" as const,
            vehicleType: rider.type,
            available: rider.available,
          }))

        setBusinessLocations(businessLocations)
        setOrderLocations(orderLocations)
        setRiderLocations(riderLocations)

        // Generar rutas entre riders y pedidos/locales (solo para órdenes asignadas)
        const routePromises: Promise<Route | null>[] = []
        
        for (const order of orderLocations) {
          if (order.assignedRiderId && (order.status === "ASSIGNED" || order.status === "IN_TRAVEL")) {
            // Buscar el rider asignado
            const rider = riderLocations.find((r) => r.id === order.assignedRiderId)
            const business = businessLocations.find((b) => b.id === order.businessId)
            
            if (!rider || !business) continue
            
            if (order.status === "ASSIGNED") {
              // Si está ASSIGNED, mostrar ambas rutas: rider->business y business->destino
              
              // Ruta 1: Rider al business (ruta actual - azul punteada)
              routePromises.push(
                getRoute(rider.position, business.position, GEOAPIFY_API_KEY).then((routePositions) => ({
                  from: rider.position,
                  to: business.position,
                  positions: routePositions && routePositions.length > 0 ? routePositions : undefined,
                  color: "#3b82f6", // Azul - ruta al local
                  weight: 4,
                  dashArray: "10, 5", // Línea punteada para indicar que va al local
                }))
              )
              
              // Ruta 2: Business al destino (ruta futura - azul más claro punteada)
              routePromises.push(
                getRoute(business.position, order.position, GEOAPIFY_API_KEY).then((routePositions) => ({
                  from: business.position,
                  to: order.position,
                  positions: routePositions && routePositions.length > 0 ? routePositions : undefined,
                  color: "#60a5fa", // Azul claro - ruta futura al destino
                  weight: 3,
                  dashArray: "5, 5", // Línea punteada más pequeña
                }))
              )
            } else if (order.status === "IN_TRAVEL") {
              // Para IN_TRAVEL, el rider va del business al destino (ruta activa - verde)
              routePromises.push(
                getRoute(business.position, order.position, GEOAPIFY_API_KEY).then((routePositions) => ({
                  from: business.position,
                  to: order.position,
                  positions: routePositions && routePositions.length > 0 ? routePositions : undefined,
                  color: "#10b981", // Verde - ruta de entrega
                  weight: 4,
                }))
              )
            }
          }
        }

        const routes = (await Promise.all(routePromises)).filter((route) => route !== null) as Route[]
        setRoutes(routes)

        // Centrar el mapa en el promedio de las coordenadas
        const allLocations = [...businessLocations, ...orderLocations, ...riderLocations]
        if (allLocations.length > 0) {
          const avgLat = allLocations.reduce((sum, loc) => sum + loc.position[0], 0) / allLocations.length
          const avgLon = allLocations.reduce((sum, loc) => sum + loc.position[1], 0) / allLocations.length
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
  }, [apiBaseUrl, refreshKey])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[600px] bg-muted/20 rounded-lg">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando mapa...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-[600px] bg-muted/20 rounded-lg">
        <div className="text-center p-8">
          <p className="text-destructive font-semibold mb-2">Error</p>
          <p className="text-muted-foreground text-sm">{error}</p>
        </div>
      </div>
    )
  }

  const allLocations = [...businessLocations, ...orderLocations, ...riderLocations]

  return (
    <Map
      apiKey={GEOAPIFY_API_KEY}
      center={mapCenter}
      zoom={mapZoom}
      locations={allLocations}
      routes={routes}
      height="600px"
      selectedBusinessId={selectedBusinessId}
    />
  )
}

