"use client"

import { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { Card } from "@/components/ui/card"
import { MapPin, Loader2, Navigation } from "lucide-react"

// Importar dinámicamente el mapa para evitar problemas de SSR
const MapContainer = dynamic(() => import("react-leaflet").then((mod) => mod.MapContainer), {
  ssr: false,
})

const TileLayer = dynamic(() => import("react-leaflet").then((mod) => mod.TileLayer), {
  ssr: false,
})

const Marker = dynamic(() => import("react-leaflet").then((mod) => mod.Marker), {
  ssr: false,
})

const Popup = dynamic(() => import("react-leaflet").then((mod) => mod.Popup), {
  ssr: false,
})

const Polyline = dynamic(() => import("react-leaflet").then((mod) => mod.Polyline), {
  ssr: false,
})

// Fix para los iconos de Leaflet en Next.js
if (typeof window !== "undefined") {
  const L = require("leaflet")
  delete (L.Icon.Default.prototype as any)._getIconUrl
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
    iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
    shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
  })
}

interface PedidoMapProps {
  address: string
  apiKey?: string
}

interface Coordinates {
  lat: number
  lng: number
}

interface RoutePoint {
  lat: number
  lng: number
}

export function PedidoMap({ address, apiKey }: PedidoMapProps) {
  const [destinationCoords, setDestinationCoords] = useState<Coordinates | null>(null)
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null)
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [routeLoading, setRouteLoading] = useState(false)
  const [routeError, setRouteError] = useState<string | null>(null)
  const [distance, setDistance] = useState<number | null>(null)
  const [duration, setDuration] = useState<number | null>(null)

  // Obtener ubicación del usuario
  useEffect(() => {
    const getUserLocation = () => {
      if (!navigator.geolocation) {
        setError("La geolocalización no está disponible en tu navegador")
        setLoading(false)
        return
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          })
        },
        (err) => {
          console.error("Error obteniendo ubicación:", err)
          setError("No se pudo obtener tu ubicación. Asegúrate de permitir el acceso a la ubicación.")
          setLoading(false)
        },
      )
    }

    getUserLocation()
  }, [])

  // Geocodificar dirección de destino
  useEffect(() => {
    const geocodeAddress = async () => {
      if (!address) {
        setLoading(false)
        return
      }

      try {
        setError(null)

        // Usar Nominatim (OpenStreetMap) para geocodificación gratuita
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1&countrycodes=ar`,
          {
            headers: {
              "User-Agent": "DeliveryPool/1.0",
            },
          },
        )

        if (!response.ok) {
          throw new Error("Error al geocodificar la dirección")
        }

        const data = await response.json()

        if (data && data.length > 0) {
          setDestinationCoords({
            lat: parseFloat(data[0].lat),
            lng: parseFloat(data[0].lon),
          })
        } else {
          setError("No se pudo encontrar la dirección de destino")
        }
      } catch (err) {
        console.error("Error geocodificando:", err)
        setError("Error al obtener la ubicación del destino")
      } finally {
        setLoading(false)
      }
    }

    geocodeAddress()
  }, [address])

  // Calcular ruta cuando tengamos ambas ubicaciones
  useEffect(() => {
    const calculateRoute = async () => {
      if (!userLocation || !destinationCoords) {
        return
      }

      try {
        setRouteLoading(true)
        setRouteError(null)

        // Usar OSRM (Open Source Routing Machine) - gratuito y sin API key
        const response = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${userLocation.lng},${userLocation.lat};${destinationCoords.lng},${destinationCoords.lat}?overview=full&geometries=geojson`,
        )

        if (!response.ok) {
          throw new Error("Error al calcular la ruta")
        }

        const data = await response.json()

        if (data.code === "Ok" && data.routes && data.routes.length > 0) {
          const route = data.routes[0]
          const geometry = route.geometry.coordinates

          // Convertir coordenadas [lng, lat] a [lat, lng] para Leaflet
          const points: RoutePoint[] = geometry.map((coord: [number, number]) => ({
            lat: coord[1],
            lng: coord[0],
          }))

          setRoutePoints(points)
          setDistance(route.distance) // en metros
          setDuration(route.duration) // en segundos
        } else {
          setRouteError("No se pudo calcular la ruta")
        }
      } catch (err) {
        console.error("Error calculando ruta:", err)
        setRouteError("Error al calcular la ruta")
      } finally {
        setRouteLoading(false)
      }
    }

    calculateRoute()
  }, [userLocation, destinationCoords])

  // Calcular centro del mapa (punto medio entre origen y destino)
  const getMapCenter = () => {
    if (userLocation && destinationCoords) {
      return [
        (userLocation.lat + destinationCoords.lat) / 2,
        (userLocation.lng + destinationCoords.lng) / 2,
      ]
    }
    return destinationCoords ? [destinationCoords.lat, destinationCoords.lng] : [-34.6037, -58.3816] // Buenos Aires por defecto
  }

  const formatDistance = (meters: number) => {
    if (meters < 1000) {
      return `${Math.round(meters)} m`
    }
    return `${(meters / 1000).toFixed(1)} km`
  }

  const formatDuration = (seconds: number) => {
    const minutes = Math.round(seconds / 60)
    if (minutes < 60) {
      return `${minutes} min`
    }
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    return `${hours}h ${mins}min`
  }

  if (loading) {
    return (
      <Card className="p-6 border-2 border-primary/20 shadow-xl">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-2" />
            <p className="text-muted-foreground">Cargando mapa...</p>
            {!userLocation && <p className="text-xs text-muted-foreground mt-2">Obteniendo tu ubicación...</p>}
          </div>
        </div>
      </Card>
    )
  }

  if (error || !destinationCoords) {
    return (
      <Card className="p-6 border-2 border-primary/20 shadow-xl">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <MapPin className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-muted-foreground">{error || "No se pudo cargar el mapa"}</p>
            <p className="text-sm text-muted-foreground mt-2">{address}</p>
          </div>
        </div>
      </Card>
    )
  }

  // URL de Stadia Maps - usando el estilo Alidade Smooth
  // Si tienes API key, puedes usar: https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key=YOUR_API_KEY
  const stadiaMapsUrl = apiKey
    ? `https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key=${apiKey}`
    : "https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png"

  const center = getMapCenter() as [number, number]

  return (
    <Card className="p-6 border-2 border-primary/20 shadow-xl overflow-hidden">
      <div className="mb-4">
        <h3 className="font-bold text-foreground text-lg flex items-center gap-2">
          <Navigation className="h-5 w-5 text-primary" />
          Ruta al destino
        </h3>
        {distance && duration && (
          <div className="mt-2 flex gap-4 text-sm text-muted-foreground">
            <span>📏 {formatDistance(distance)}</span>
            <span>⏱️ {formatDuration(duration)}</span>
          </div>
        )}
        {routeLoading && (
          <div className="mt-2 text-xs text-muted-foreground flex items-center gap-2">
            <Loader2 className="h-3 w-3 animate-spin" />
            Calculando ruta...
          </div>
        )}
        {routeError && (
          <div className="mt-2 text-xs text-destructive">{routeError}</div>
        )}
      </div>
      <div className="rounded-lg overflow-hidden border-2 border-primary/20" style={{ height: "400px" }}>
        <MapContainer
          center={center}
          zoom={userLocation && destinationCoords ? 12 : 15}
          style={{ height: "100%", width: "100%" }}
          scrollWheelZoom={true}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.stadiamaps.com/" target="_blank">Stadia Maps</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url={stadiaMapsUrl}
          />
          
          {/* Ruta */}
          {routePoints.length > 0 && (
            <Polyline
              positions={routePoints}
              color="#FFC107"
              weight={5}
              opacity={0.7}
            />
          )}

          {/* Marcador de tu ubicación */}
          {userLocation && (
            <Marker position={[userLocation.lat, userLocation.lng]}>
              <Popup>
                <div className="text-sm">
                  <p className="font-semibold">📍 Tu ubicación</p>
                </div>
              </Popup>
            </Marker>
          )}

          {/* Marcador de destino */}
          <Marker position={[destinationCoords.lat, destinationCoords.lng]}>
            <Popup>
              <div className="text-sm">
                <p className="font-semibold">🎯 Destino</p>
                <p className="text-xs text-muted-foreground mt-1">{address}</p>
              </div>
            </Popup>
          </Marker>
        </MapContainer>
      </div>
    </Card>
  )
}

