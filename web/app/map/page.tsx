"use client"

import type React from "react"
import { useEffect, useState } from "react"
import { MapPin, Navigation, Store, Package, Bike, Phone, Clock, CreditCard } from "lucide-react"
import { Card } from "@/components/ui/card"
import { GeoapifyContext } from "@geoapify/react-geocoder-autocomplete"
import "@geoapify/geocoder-autocomplete/styles/minimal.css"
import { Map, type MapLocation, type Route } from "@/components/Map"

// Geoapify API Key - puede configurarse mediante variable de entorno
const GEOAPIFY_API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || ""

type OrderStatus = "PENDING" | "ASSIGNED" | "IN_TRAVEL" | "DELIVERED" | "CANCELLED"
type VehicleType = "BIKE" | "MOTORCYCLE" | "CAR"

// Businesses hardcodeados
const HARDCODED_BUSINESSES = [
  {
    id: 1,
    name: "Business Villa Urquiza",
    address: "Altolaguirre 2210, Villa Urquiza, C1431 Buenos Aires, Argentina",
  },
  {
    id: 2,
    name: "Business Belgrano",
    address: "Juramento 3456, Belgrano, C1428 Buenos Aires, Argentina",
  },
  {
    id: 3,
    name: "Business Colegiales",
    address: "Conde 1800, Colegiales, C1426 Buenos Aires, Argentina",
  },
]

// Órdenes hardcodeadas con asignación de riders
const HARDCODED_ORDERS = [
  {
    id: 101,
    description: "Pizza Margherita x2",
    destination_address: "Av. Santa Fe 2500, Palermo, C1425 Buenos Aires, Argentina",
    status: "PENDING" as OrderStatus,
    amount: 4500,
    businessId: 1,
    assignedRiderId: undefined, // Sin rider asignado
  },
  {
    id: 102,
    description: "Hamburguesa completa con papas",
    destination_address: "Av. Corrientes 3500, Almagro, C1193 Buenos Aires, Argentina",
    status: "ASSIGNED" as OrderStatus,
    amount: 3200,
    businessId: 2,
    assignedRiderId: 201, // Juan Pérez asignado, va al local
  },
  {
    id: 103,
    description: "Sushi combo para 2 personas",
    destination_address: "Av. Cabildo 2000, Belgrano, C1428 Buenos Aires, Argentina",
    status: "IN_TRAVEL" as OrderStatus,
    amount: 8500,
    businessId: 3,
    assignedRiderId: 202, // María González asignada, va al destino
  },
  {
    id: 104,
    description: "Empanadas x12 (variadas)",
    destination_address: "Av. Córdoba 1800, Palermo, C1055 Buenos Aires, Argentina",
    status: "PENDING" as OrderStatus,
    amount: 2800,
    businessId: 1,
    assignedRiderId: undefined, // Sin rider asignado
  },
  {
    id: 105,
    description: "Pasta carbonara x2",
    destination_address: "Av. Scalabrini Ortiz 1200, Palermo, C1414 Buenos Aires, Argentina",
    status: "ASSIGNED" as OrderStatus,
    amount: 5200,
    businessId: 2,
    assignedRiderId: 204, // Ana Martínez asignada, va al local
  },
]

// Riders hardcodeados
const HARDCODED_RIDERS = [
  {
    id: 201,
    firstName: "Juan",
    surname: "Pérez",
    vehicleType: "BIKE" as VehicleType,
    available: true,
    licensePlate: "ABC123",
  },
  {
    id: 202,
    firstName: "María",
    surname: "González",
    vehicleType: "MOTORCYCLE" as VehicleType,
    available: true,
    licensePlate: "DEF456",
  },
  {
    id: 203,
    firstName: "Carlos",
    surname: "Rodríguez",
    vehicleType: "CAR" as VehicleType,
    available: false,
    licensePlate: "GHI789",
  },
  {
    id: 204,
    firstName: "Ana",
    surname: "Martínez",
    vehicleType: "BIKE" as VehicleType,
    available: true,
    licensePlate: "JKL012",
  },
  {
    id: 205,
    firstName: "Luis",
    surname: "Fernández",
    vehicleType: "MOTORCYCLE" as VehicleType,
    available: true,
    licensePlate: "MNO345",
  },
  {
    id: 206,
    firstName: "Laura",
    surname: "López",
    vehicleType: "CAR" as VehicleType,
    available: true,
    licensePlate: "PQR678",
  },
]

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

// Función para geocodificar una dirección usando Geoapify
async function geocodeAddress(address: string, apiKey: string): Promise<[number, number] | null> {
  try {
    const response = await fetch(
      `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(address)}&apiKey=${apiKey}&limit=1`,
    )
    const data = await response.json()

    if (data.features && data.features.length > 0) {
      const [lon, lat] = data.features[0].geometry.coordinates
      return [lat, lon]
    }
    return null
  } catch (error) {
    console.error("Error geocodificando dirección:", error)
    return null
  }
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
        // Geocodificar todas las direcciones de los businesses
        const businessLocationPromises = HARDCODED_BUSINESSES.map(async (business) => {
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
        const orderLocationPromises = HARDCODED_ORDERS.map(async (order) => {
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
              businessId: order.businessId,
              assignedRiderId: order.assignedRiderId,
            } as MapLocation
          }
          return null
        })

        const businessLocations = (await Promise.all(businessLocationPromises)).filter((loc) => loc !== null) as MapLocation[]
        const orderLocations = (await Promise.all(orderLocationPromises)).filter((loc) => loc !== null) as MapLocation[]

        // Generar ubicaciones para los riders cerca de businesses u órdenes
        // Combinar todas las ubicaciones de referencia (businesses + órdenes)
        const allReferenceLocations = [...businessLocations, ...orderLocations]
        
        const riderLocations: MapLocation[] = HARDCODED_RIDERS.map((rider, index) => {
          // Seleccionar un punto de referencia aleatorio (business u orden)
          const referenceIndex = index % allReferenceLocations.length
          const referencePoint = allReferenceLocations[referenceIndex]?.position || [-34.6037, -58.3816] // fallback a centro de CABA
          
          // Generar ubicación cerca del punto de referencia (5-6 cuadras mínimo)
          const position = generateLocationNearReference(referencePoint)
          
          return {
            id: rider.id,
            name: `${rider.firstName} ${rider.surname}`,
            address: `Patente: ${rider.licensePlate}`,
            position,
            type: "rider" as const,
            vehicleType: rider.vehicleType,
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
        <div className="flex items-center justify-center h-screen">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Cargando mapa...</p>
          </div>
        </div>
      </GeoapifyContext>
    )
  }

  return (
    <GeoapifyContext apiKey={GEOAPIFY_API_KEY}>
      <main className="min-h-screen bg-gradient-to-br from-background via-muted to-background p-4 md:p-8">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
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
                            <div className="flex items-center justify-between gap-2">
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
      </main>
    </GeoapifyContext>
  )
}
