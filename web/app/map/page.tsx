"use client"

import type React from "react"
import { useEffect, useState } from "react"
import { MapPin, Navigation, Store, Package, Bike, Phone, Clock, CreditCard } from "lucide-react"
import { Card } from "@/components/ui/card"
import { CommerceAppScreen } from "@/components/CommerceAppScreen"
import { GeoapifyContext } from "@geoapify/react-geocoder-autocomplete"
import "@geoapify/geocoder-autocomplete/styles/minimal.css"
import { Map, type MapLocation, type Route } from "@/components/Map"
import { apiFetch } from "@/lib/api-client"
import { persistResolvedMapPositionIfNeeded } from "@/lib/persist-geocoded-coords"
import { isOrderVisibleOnMap } from "@/lib/order-map-visibility"
import { resolveMapPositionWithOptionalGeocode } from "@/lib/resolve-map-position"

// Geoapify API Key - puede configurarse mediante variable de entorno
const GEOAPIFY_API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || ""

type OrderStatus = "PENDING" | "READY" | "ASSIGNED" | "IN_TRAVEL" | "DELIVERED" | "CANCELLED"
type VehicleType = "BIKE" | "MOTORCYCLE" | "CAR"

function getApiBaseUrl(): string {
  if (typeof window === "undefined") return "http://localhost:8080"
  return (
    (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:8080"
  )
}

interface ApiBusiness {
  id: number
  name: string
  address: string
  latitude?: number | null
  longitude?: number | null
}

interface ApiOrder {
  id: number
  description: string
  destination_address: string
  destination_latitude?: number | null
  destination_longitude?: number | null
  status: OrderStatus
  amount: number
  business: { id: number; name: string; address: string; latitude?: number | null; longitude?: number | null }
  rider?: { id: number; name: string } | null
}

interface ApiRider {
  id: number
  first_name: string
  surname: string
  type: VehicleType
  license_plate: string
  available: boolean
  latitude?: number | null
  longitude?: number | null
}

// Función para generar una ubicación cerca de un punto de referencia (business u orden)
// A una distancia de 5-6 cuadras (500-600 metros) como mínimo
function generateLocationNearReference(referencePoint: [number, number]): [number, number] {
  // 1 cuadra ≈ 100 metros en Buenos Aires
  // 5-6 cuadras = 500-600 metros
  const minDistanceMeters = 500 // 5 cuadras mínimo
  const maxDistanceMeters = 800 // 8 cuadras máximo (para más variación)
  
  // Distancia aleatoria entre min y max
  const distanceMeters = minDistanceMeters + Math.random() * (maxDistanceMeters - minDistanceMeters)
  
  // Dirección aleatoria (0 a 360 grados)
  const bearing = Math.random() * 360
  
  // Convertir distancia de metros a grados
  // Aproximadamente: 1 grado de latitud ≈ 111 km, 1 grado de longitud ≈ 111 km * cos(latitud)
  const latRad = (referencePoint[0] * Math.PI) / 180
  const distanceLat = distanceMeters / 111000 // distancia en grados de latitud
  const distanceLon = distanceMeters / (111000 * Math.cos(latRad)) // distancia en grados de longitud
  
  // Calcular nueva posición usando trigonometría
  const bearingRad = (bearing * Math.PI) / 180
  const newLat = referencePoint[0] + distanceLat * Math.cos(bearingRad)
  const newLon = referencePoint[1] + distanceLon * Math.sin(bearingRad)
  
  // Asegurar que esté dentro de CABA (evitar el mar)
  const minLat = -34.7
  const maxLat = -34.53
  const minLon = -58.53
  const maxLon = -58.35
  
  // Si está fuera de los límites, ajustar al límite más cercano
  const clampedLat = Math.max(minLat, Math.min(maxLat, newLat))
  const clampedLon = Math.max(minLon, Math.min(maxLon, newLon))
  
  return [clampedLat, clampedLon]
}

// Función para obtener ruta real usando la API de routing de Geoapify
async function getRoute(
  from: [number, number],
  to: [number, number],
  apiKey: string,
): Promise<[number, number][] | null> {
  try {
    // Formato para Geoapify: lat,lon|lat,lon (el error indica que espera este orden)
    const waypoints = `${from[0]},${from[1]}|${to[0]},${to[1]}`
    const url = `https://api.geoapify.com/v1/routing?waypoints=${waypoints}&mode=drive&apiKey=${apiKey}`
    
    console.log("Llamando a Geoapify routing:", url)
    
    const response = await fetch(url)
    
    if (!response.ok) {
      console.error("Error en respuesta de routing:", response.status, response.statusText)
      const errorData = await response.json()
      console.error("Error details:", errorData)
      return null
    }
    
    const data = await response.json()
    console.log("Respuesta completa de Geoapify:", data)

    if (data.features && data.features.length > 0) {
      // La ruta viene en formato GeoJSON LineString con coordenadas [lon, lat]
      const feature = data.features[0]
      const coordinates = feature.geometry?.coordinates
      
      if (!coordinates || !Array.isArray(coordinates) || coordinates.length === 0) {
        console.warn("Ruta sin coordenadas válidas", feature)
        return null
      }
      
      // Verificar la estructura de las coordenadas
      // GeoJSON LineString tiene coordenadas como [[lon, lat], [lon, lat], ...]
      let routeCoordinates: [number, number][] = []
      
      if (Array.isArray(coordinates)) {
        // Verificar si es un array de arrays (LineString)
        if (coordinates.length > 0 && Array.isArray(coordinates[0])) {
          // Verificar si el primer elemento es un array de números
          if (typeof coordinates[0][0] === 'number' && typeof coordinates[0][1] === 'number') {
            // Es un LineString normal: [[lon, lat], [lon, lat], ...]
            routeCoordinates = coordinates.map((coord: any) => {
              if (Array.isArray(coord) && coord.length >= 2 && 
                  typeof coord[0] === 'number' && typeof coord[1] === 'number') {
                return [coord[0], coord[1]] as [number, number]
              }
              return null
            }).filter((coord): coord is [number, number] => coord !== null)
          } else if (Array.isArray(coordinates[0][0])) {
            // MultiLineString: [[[lon, lat], [lon, lat]], [[lon, lat], [lon, lat]]]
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
        console.warn(`Ruta tiene menos de 2 puntos: ${routeCoordinates.length}`, coordinates)
        return null
      }
      
      // Convertir de [lon, lat] (GeoJSON) a [lat, lon] (Leaflet)
      const routePositions = routeCoordinates.map((coord: [number, number]) => [coord[1], coord[0]] as [number, number])
      console.log(`Ruta obtenida con ${routePositions.length} puntos`)
      return routePositions
    }
    
    console.warn("No se encontraron features en la respuesta de routing:", data)
    return null
  } catch (error) {
    console.error("Error obteniendo ruta:", error)
    return null
  }
}

export default function MapPage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lon: number } | null>(null)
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
        const base = getApiBaseUrl()
        const [bizRes, ordRes, ridRes] = await Promise.all([
          apiFetch("/api/businesses", {}, { baseUrl: base }),
          apiFetch("/api/orders", {}, { baseUrl: base }),
          apiFetch("/api/riders", {}, { baseUrl: base }),
        ])
        if (!bizRes.ok || !ordRes.ok || !ridRes.ok) {
          setError("No se pudieron cargar negocios, pedidos o riders desde el backend.")
          setLoading(false)
          return
        }
        const businessesFromApi: ApiBusiness[] = await bizRes.json()
        const ordersFromApi: ApiOrder[] = (await ordRes.json()).filter((o) =>
          isOrderVisibleOnMap(o.status),
        )
        const ridersFromApi: ApiRider[] = await ridRes.json()

        const businessLocations = (
          await Promise.all(
            businessesFromApi.map(async (business) => {
              const resolved = await resolveMapPositionWithOptionalGeocode({
                address: business.address,
                latitude: business.latitude,
                longitude: business.longitude,
                apiKey: GEOAPIFY_API_KEY,
              })
              if (!resolved) return null
              await persistResolvedMapPositionIfNeeded(base, "business", business.id, resolved)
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
            ordersFromApi.map(async (order) => {
              const resolved = await resolveMapPositionWithOptionalGeocode({
                address: order.destination_address,
                latitude: order.destination_latitude,
                longitude: order.destination_longitude,
                apiKey: GEOAPIFY_API_KEY,
              })
              if (!resolved) return null
              await persistResolvedMapPositionIfNeeded(base, "order", order.id, resolved)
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
              } as MapLocation
            }),
          )
        ).filter((loc): loc is MapLocation => loc !== null)

        const allReferenceLocations = [...businessLocations, ...orderLocations]
        const fallbackCenter: [number, number] = [-34.6037, -58.3816]

        const riderLocations: MapLocation[] = ridersFromApi.map((rider, index) => {
          let position: [number, number] | null = null
          if (rider.latitude != null && rider.longitude != null) {
            position = [rider.latitude, rider.longitude]
          } else if (allReferenceLocations.length > 0) {
            const referenceIndex = index % allReferenceLocations.length
            const referencePoint = allReferenceLocations[referenceIndex]?.position || fallbackCenter
            position = generateLocationNearReference(referencePoint)
          } else {
            position = fallbackCenter
          }
          return {
            id: rider.id,
            name: `${rider.first_name} ${rider.surname}`,
            address: `Patente: ${rider.license_plate}`,
            position,
            type: "rider" as const,
            vehicleType: rider.type,
            available: rider.available,
          }
        })

        setBusinessLocations(businessLocations)
        setOrderLocations(orderLocations)
        setRiderLocations(riderLocations)

        // Generar rutas entre riders y pedidos/locales usando la API de Geoapify
        console.log("Generando rutas...")
        
        // Para cada orden asignada, crear una ruta
        const routePromises = orderLocations.map(async (order) => {
          if (order.assignedRiderId && (order.status === "ASSIGNED" || order.status === "IN_TRAVEL")) {
            // Buscar el rider asignado
            const rider = riderLocations.find((r) => r.id === order.assignedRiderId)
            
            if (rider) {
              if (order.status === "ASSIGNED") {
                // Si está ASSIGNED, el rider va al local (business) a recoger el pedido
                const business = businessLocations.find((b) => b.id === order.businessId)
                if (business) {
                  console.log(`Obteniendo ruta de rider ${rider.id} a business ${business.id}`)
                  console.log(`Posición rider: [${rider.position[0]}, ${rider.position[1]}]`)
                  console.log(`Posición business: [${business.position[0]}, ${business.position[1]}]`)
                  
                  // Validar que las posiciones sean válidas
                  if (!rider.position || !business.position || 
                      rider.position.length !== 2 || business.position.length !== 2 ||
                      isNaN(rider.position[0]) || isNaN(rider.position[1]) ||
                      isNaN(business.position[0]) || isNaN(business.position[1])) {
                    console.error("Posiciones inválidas para la ruta")
                    return null
                  }
                  
                  const routePositions = await getRoute(rider.position, business.position, GEOAPIFY_API_KEY)
                  
                  // Si no se pudo obtener la ruta, usar línea recta como fallback
                  const route: Route = {
                    from: rider.position,
                    to: business.position,
                    positions: routePositions && routePositions.length > 0 ? routePositions : undefined,
                    color: "#3b82f6", // Azul para ir al local
                    weight: 4,
                    dashArray: "10, 5", // Línea punteada
                  }
                  console.log("Ruta ASSIGNED creada:", route, "Posiciones:", route.positions?.length || "fallback a línea recta")
                  return route
                }
              } else if (order.status === "IN_TRAVEL") {
                // Si está IN_TRAVEL, el rider va al destino del pedido
                console.log(`Obteniendo ruta de rider ${rider.id} a orden ${order.id}`)
                console.log(`Posición rider: [${rider.position[0]}, ${rider.position[1]}]`)
                console.log(`Posición orden: [${order.position[0]}, ${order.position[1]}]`)
                
                // Validar que las posiciones sean válidas
                if (!rider.position || !order.position || 
                    rider.position.length !== 2 || order.position.length !== 2 ||
                    isNaN(rider.position[0]) || isNaN(rider.position[1]) ||
                    isNaN(order.position[0]) || isNaN(order.position[1])) {
                  console.error("Posiciones inválidas para la ruta")
                  return null
                }
                
                const routePositions = await getRoute(rider.position, order.position, GEOAPIFY_API_KEY)
                
                // Si no se pudo obtener la ruta, usar línea recta como fallback
                const route: Route = {
                  from: rider.position,
                  to: order.position,
                  positions: routePositions && routePositions.length > 0 ? routePositions : undefined,
                  color: "#10b981", // Verde para ir al destino
                  weight: 4,
                  dashArray: undefined, // Línea continua
                }
                console.log("Ruta IN_TRAVEL creada:", route, "Posiciones:", route.positions?.length || "fallback a línea recta")
                return route
              }
            }
          }
          return null
        })

        const routes = (await Promise.all(routePromises)).filter((route) => route !== null) as Route[]
        console.log(`Rutas generadas: ${routes.length}`, routes)
        setRoutes(routes)

        // Si hay locations, centrar el mapa en el promedio de sus coordenadas
        const allLocations = [...businessLocations, ...orderLocations, ...riderLocations]
        if (allLocations.length > 0) {
          const avgLat = allLocations.reduce((sum, loc) => sum + loc.position[0], 0) / allLocations.length
          const avgLon = allLocations.reduce((sum, loc) => sum + loc.position[1], 0) / allLocations.length
          setMapCenter([avgLat, avgLon])
          setMapZoom(12)
        }

        // Intentar obtener la ubicación actual del usuario
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              const { latitude, longitude } = position.coords
              setCurrentLocation({ lat: latitude, lon: longitude })
            },
            (err) => {
              console.warn("Error obteniendo ubicación:", err)
            },
          )
        }

        setLoading(false)
      } catch (err) {
        console.error("Error inicializando mapa:", err)
        setError("Error al cargar el mapa. Asegúrate de que NEXT_PUBLIC_GEOAPIFY_API_KEY esté configurada correctamente.")
        setLoading(false)
      }
    }

    initializeMap()
  }, [])

  if (loading) {
    return (
      <GeoapifyContext apiKey={GEOAPIFY_API_KEY}>
        <CommerceAppScreen loadingMessage="Cargando mapa…" mainClassName="p-4 md:p-8">
          <div className="flex items-center justify-center py-24">
            <div className="text-center">
              <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-b-2 border-primary" />
              <p className="text-muted-foreground">Preparando mapa…</p>
            </div>
          </div>
        </CommerceAppScreen>
      </GeoapifyContext>
    )
  }

  return (
    <GeoapifyContext apiKey={GEOAPIFY_API_KEY}>
      <CommerceAppScreen mainClassName="p-4 md:p-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8">
            <div className="mb-2 flex items-center gap-3">
              <div className="p-3 bg-primary rounded-lg shadow-lg">
                <Navigation className="h-8 w-8 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                  Mapa de DeliveryPool
                </h1>
                <p className="text-muted-foreground font-medium">Visualización de ubicaciones en tiempo real</p>
              </div>
            </div>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="mb-6 p-4 bg-destructive/10 text-destructive border border-destructive/20 rounded-lg flex items-start gap-3 backdrop-blur-sm">
              <MapPin className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Error</p>
                <p className="text-sm">{error}</p>
              </div>
            </div>
          )}

          {/* Map Container */}
          <Card className="p-6 border-2 border-secondary/20 shadow-xl bg-card">
            <div className="mb-4">
              <h2 className="text-2xl font-bold text-foreground">Mapa Interactivo</h2>
              <div className="h-1 w-16 bg-gradient-to-r from-secondary to-primary rounded-full mt-2"></div>
            </div>

            <Map
              apiKey={GEOAPIFY_API_KEY}
              center={mapCenter}
              zoom={mapZoom}
              locations={[...businessLocations, ...orderLocations, ...riderLocations]}
              routes={routes}
              currentLocation={currentLocation || undefined}
              height="600px"
            />

            {/* Businesses List */}
            {businessLocations.length > 0 && (
              <div className="mt-6">
                <h3 className="text-lg font-bold text-foreground mb-4">Businesses</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {businessLocations.map((business) => (
                    <div
                      key={business.id}
                      className="p-4 bg-muted/30 rounded-lg border border-muted/60 hover:border-primary/50 transition-all"
                    >
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-primary/10 rounded-lg">
                          <Store className="h-5 w-5 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-bold text-foreground mb-1">{business.name}</h4>
                          <p className="text-sm text-muted-foreground line-clamp-2">{business.address}</p>
                          <p className="text-xs text-muted-foreground mt-2">
                            {business.position[0].toFixed(6)}, {business.position[1].toFixed(6)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Orders List */}
            {orderLocations.length > 0 && (
              <div className="mt-6">
                <h3 className="text-lg font-bold text-foreground mb-4">Órdenes</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {orderLocations.map((order) => {
                    const getStatusColor = (status: string) => {
                      switch (status) {
                        case "PENDING":
                          return "bg-yellow-400/20 text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-300 border border-yellow-300/50"
                        case "ASSIGNED":
                          return "bg-blue-400/20 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 border border-blue-300/50"
                        case "IN_TRAVEL":
                          return "bg-green-400/20 text-green-700 dark:bg-green-500/20 dark:text-green-300 border border-green-300/50"
                        default:
                          return "bg-gray-400/20 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300 border border-gray-300/50"
                      }
                    }
                    return (
                      <div
                        key={order.id}
                        className="p-4 bg-muted/30 rounded-lg border border-muted/60 hover:border-primary/50 transition-all"
                      >
                        <div className="flex items-start gap-3">
                          <div className="p-2 bg-orange-500/10 rounded-lg">
                            <Package className="h-5 w-5 text-orange-500" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-bold text-foreground mb-1">{order.name}</h4>
                            {order.description && (
                              <p className="text-sm text-foreground mb-2">{order.description}</p>
                            )}
                            <p className="text-xs text-muted-foreground line-clamp-2 mb-2">{order.address}</p>
                            {order.clientPhone && (
                              <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                                <Phone className="h-3 w-3 text-blue-500" />
                                <span>{order.clientPhone}</span>
                              </div>
                            )}
                            {order.paymentMethod && (
                              <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                                <CreditCard className="h-3 w-3 text-green-500" />
                                <span className="font-semibold">{order.paymentMethod}</span>
                              </div>
                            )}
                            {order.estimatedReadyTime && (
                              <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                                <Clock className="h-3 w-3 text-orange-500" />
                                <span>
                                  {new Date(order.estimatedReadyTime).toLocaleString('es-AR', {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </span>
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              {order.status && (
                                <span className={`inline-block px-2 py-1 rounded-full text-xs font-bold ${getStatusColor(order.status)}`}>
                                  {order.status}
                                </span>
                              )}
                              {order.amount !== undefined && (
                                <span className="text-sm font-bold text-green-600">
                                  ${order.amount.toFixed(2)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Riders List */}
            {riderLocations.length > 0 && (
              <div className="mt-6">
                <h3 className="text-lg font-bold text-foreground mb-4">Riders</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {riderLocations.map((rider) => {
                    const getVehicleEmoji = (type: string) => {
                      if (type === "MOTORCYCLE") return "🏍️"
                      if (type === "CAR") return "🚗"
                      return "🚴"
                    }
                    return (
                      <div
                        key={rider.id}
                        className="p-4 bg-muted/30 rounded-lg border border-muted/60 hover:border-primary/50 transition-all"
                      >
                        <div className="flex items-start gap-3">
                          <div className={`p-2 rounded-lg ${rider.available ? "bg-green-500/10" : "bg-gray-500/10"}`}>
                            <Bike className={`h-5 w-5 ${rider.available ? "text-green-500" : "text-gray-500"}`} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-bold text-foreground mb-1">{rider.name}</h4>
                            <p className="text-sm text-muted-foreground mb-2">
                              <span className="text-lg mr-2">{getVehicleEmoji(rider.vehicleType || "")}</span>
                              {rider.vehicleType}
                            </p>
                            <p className="text-xs text-muted-foreground mb-2">{rider.address}</p>
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-block px-2 py-1 rounded-full text-xs font-bold ${
                                  rider.available
                                    ? "bg-green-400/20 text-green-700 dark:bg-green-500/20 dark:text-green-300 border border-green-300/50"
                                    : "bg-gray-400/20 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300 border border-gray-300/50"
                                }`}
                              >
                                {rider.available ? "Disponible" : "No disponible"}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-2">
                              {rider.position[0].toFixed(6)}, {rider.position[1].toFixed(6)}
                            </p>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {currentLocation && (
              <div className="mt-4 p-4 bg-muted/30 rounded-lg border border-muted/60">
                <p className="text-sm text-muted-foreground">
                  <span className="font-semibold">Ubicación actual:</span> {currentLocation.lat.toFixed(6)},{" "}
                  {currentLocation.lon.toFixed(6)}
                </p>
              </div>
            )}

            {!GEOAPIFY_API_KEY && (
              <div className="mt-4 p-4 bg-yellow-500/10 text-yellow-700 dark:text-yellow-300 border border-yellow-500/20 rounded-lg">
                <p className="text-sm">
                  <span className="font-semibold">Nota:</span> Configura la variable de entorno{" "}
                  <code className="bg-muted px-2 py-1 rounded">NEXT_PUBLIC_GEOAPIFY_API_KEY</code> para habilitar el
                  mapa.
                </p>
              </div>
            )}
          </Card>
        </div>
      </CommerceAppScreen>
    </GeoapifyContext>
  )
}
