"use client"

import type React from "react"
import { useEffect } from "react"
import dynamic from "next/dynamic"
import "leaflet/dist/leaflet.css"

// Dynamic import para react-leaflet (solo en cliente)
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

export interface MapLocation {
  id: number
  name: string
  address: string
  position: [number, number]
  type?: "business" | "order" | "rider" | "current" | "poolLocale" | "poolStop"
  /** Etiqueta opaca en pins del pool (L1, P2, …). */
  stopLabel?: string
  stopKind?: "pickup" | "delivery"
  status?: string
  description?: string
  amount?: number
  vehicleType?: string
  on_shift?: boolean
  businessId?: number
  assignedRiderId?: number
  clientPhone?: string
  estimatedReadyTime?: string | null
  paymentMethod?: string
}

export interface Route {
  from: [number, number]
  to: [number, number]
  positions?: [number, number][] // Coordenadas de la ruta completa
  color: string
  weight?: number
  dashArray?: string
}

interface MapProps {
  apiKey: string
  center?: [number, number]
  zoom?: number
  locations?: MapLocation[]
  routes?: Route[]
  currentLocation?: { lat: number; lon: number }
  className?: string
  height?: string
  selectedBusinessId?: number
}

// Función para crear iconos personalizados
function createCustomIcon(
  type: "business" | "order" | "rider" | "current" | "poolLocale" | "poolStop",
  status?: string,
  vehicleType?: string,
  onShift?: boolean,
  stopLabel?: string,
  stopKind?: "pickup" | "delivery",
) {
  if (typeof window === "undefined") return null

  const L = require("leaflet")

  let iconHtml = ""
  let iconSize: [number, number] = [32, 32]
  let iconAnchor: [number, number] = [16, 32]


  if (type === "poolLocale" || type === "poolStop") {
    const label = stopLabel ?? "·"
    const bg =
      type === "poolLocale"
        ? "#64748b"
        : stopKind === "pickup"
          ? "#d97706"
          : "#7c3aed"
    iconSize = [22, 22]
    iconAnchor = [11, 11]
    iconHtml = `<div style="
        background: ${bg};
        width: 22px;
        height: 22px;
        border-radius: 50%;
        border: 2px solid white;
        box-shadow: 0 1px 4px rgba(0,0,0,0.35);
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        font-size: 9px;
        font-weight: 700;
        font-family: Aptos, "Avenir Next", "Segoe UI Variable", "Segoe UI", sans-serif;
        line-height: 1;
      ">${label}</div>`
  } else if (type === "business") {
    // Icono de tienda (store) - azul
    iconHtml = `
      <div style="
        background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
        width: 32px;
        height: 32px;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        border: 3px solid white;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <div style="
          transform: rotate(45deg);
          color: white;
          font-size: 18px;
          font-weight: bold;
        ">🏪</div>
      </div>
    `
  } else if (type === "order") {
    // Icono de paquete/envío - color según status
    let color = "#f59e0b" // amarillo para PENDING
    if (status === "ASSIGNED") color = "#3b82f6" // azul
    if (status === "IN_TRAVEL") color = "#10b981" // verde
    if (status === "DELIVERED") color = "#6b7280" // gris
    if (status === "CANCELLED") color = "#ef4444" // rojo

    iconHtml = `
      <div style="
        background: linear-gradient(135deg, ${color} 0%, ${color}dd 100%);
        width: 36px;
        height: 36px;
        border-radius: 8px;
        border: 3px solid white;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <div style="
          color: white;
          font-size: 20px;
        ">📦</div>
      </div>
    `
    iconSize = [36, 36]
    iconAnchor = [18, 36]
  } else if (type === "current") {
    // Icono de ubicación actual - azul con pulso
    iconHtml = `
      <div style="
        background: #3b82f6;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: 4px solid white;
        box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.3), 0 2px 8px rgba(0,0,0,0.3);
      "></div>
    `
    iconSize = [24, 24]
    iconAnchor = [12, 12]
  } else if (type === "rider") {
    // Icono de rider - color según turno activo y tipo de vehículo
    let color = onShift ? "#10b981" : "#6b7280" // verde si en turno, gris si no
    let emoji = "🚴" // bicicleta por defecto
    if (vehicleType === "MOTORCYCLE") emoji = "🏍️"
    if (vehicleType === "CAR") emoji = "🚗"

    iconHtml = `
      <div style="
        background: linear-gradient(135deg, ${color} 0%, ${color}dd 100%);
        width: 40px;
        height: 40px;
        border-radius: 50%;
        border: 3px solid white;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
      ">
        <div style="
          color: white;
          font-size: 24px;
        ">${emoji}</div>
        ${onShift ? `
          <div style="
            position: absolute;
            top: -2px;
            right: -2px;
            width: 12px;
            height: 12px;
            background: #10b981;
            border-radius: 50%;
            border: 2px solid white;
            box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.3);
          "></div>
        ` : ""}
      </div>
    `
    iconSize = [40, 40]
    iconAnchor = [20, 20]
  }

  return L.divIcon({
    className: "custom-marker",
    html: iconHtml,
    iconSize,
    iconAnchor,
    popupAnchor: [0, -iconAnchor[1]],
  })
}

export function Map({ apiKey, center = [-34.6037, -58.3816], zoom = 13, locations = [], routes = [], currentLocation, className = "", height = "600px", selectedBusinessId }: MapProps) {
  useEffect(() => {
    // Fix para iconos de Leaflet en Next.js
    if (typeof window !== "undefined") {
      const L = require("leaflet")
      delete (L.Icon.Default.prototype as any)._getIconUrl
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
        iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
        shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
      })
    }
  }, [])

  if (!apiKey) {
    return (
      <div className={`w-full flex items-center justify-center bg-muted/20 ${className}`} style={{ height }}>
        <div className="text-center p-8">
          <p className="text-muted-foreground text-lg">Configura NEXT_PUBLIC_GEOAPIFY_API_KEY para habilitar el mapa</p>
        </div>
      </div>
    )
  }

  return (
    <div className={`w-full rounded-lg border-2 border-muted/60 shadow-lg overflow-hidden ${className}`} style={{ height }}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom={true} className="w-full h-full">
        <TileLayer
          url={`https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${apiKey}`}
          attribution='Powered by <a href="https://www.geoapify.com/" target="_blank">Geoapify</a> | © OpenStreetMap <a href="https://www.openstreetmap.org/copyright" target="_blank">contributors</a>'
          maxZoom={20}
          minZoom={1}
        />
        {locations.map((location) => {
          const icon = location.type
            ? createCustomIcon(
                location.type,
                location.status,
                location.vehicleType,
                location.on_shift,
                location.stopLabel,
                location.stopKind,
              )
            : undefined
          const uniqueKey = `${location.type || "unknown"}-${location.stopLabel ?? location.id}`
          const isPoolPin = location.type === "poolLocale" || location.type === "poolStop"
          const isOwnOrder =
            location.type === "order" && selectedBusinessId && location.businessId === selectedBusinessId
          const showAllFields =
            !isPoolPin && (location.type !== "order" || isOwnOrder || !selectedBusinessId)
          
          return (
            <Marker key={uniqueKey} position={location.position} icon={icon}>
              <Popup>
                <div style={{ minWidth: isPoolPin ? "120px" : "200px" }}>
                  <b style={{ fontSize: "14px", display: "block", marginBottom: "4px" }}>{location.name}</b>
                  {!isPoolPin && location.description && (
                    <p style={{ fontSize: "12px", margin: "4px 0", color: "#666" }}>{location.description}</p>
                  )}
                  {!isPoolPin && (
                    <p style={{ fontSize: "11px", margin: "4px 0", color: "#888" }}>{location.address}</p>
                  )}
                  {isPoolPin && (
                    <p style={{ fontSize: "11px", margin: "4px 0", color: "#888" }}>
                      {location.type === "poolLocale" ? "Otro local del pool" : "Parada del pool"}
                    </p>
                  )}
                  {location.status && (
                    <span
                      style={{
                        display: "inline-block",
                        padding: "2px 8px",
                        borderRadius: "12px",
                        fontSize: "10px",
                        fontWeight: "bold",
                        marginTop: "4px",
                        backgroundColor: location.status === "PENDING" ? "#fef3c7" : location.status === "ASSIGNED" ? "#dbeafe" : location.status === "IN_TRAVEL" ? "#d1fae5" : "#e5e7eb",
                        color: location.status === "PENDING" ? "#92400e" : location.status === "ASSIGNED" ? "#1e40af" : location.status === "IN_TRAVEL" ? "#065f46" : "#374151",
                      }}
                    >
                      {location.status}
                    </span>
                  )}
                  {showAllFields && location.amount !== undefined && (
                    <p style={{ fontSize: "12px", marginTop: "4px", fontWeight: "bold", color: "#059669" }}>
                      ${location.amount.toFixed(2)}
                    </p>
                  )}
                  {showAllFields && location.clientPhone && (
                    <p style={{ fontSize: "11px", marginTop: "4px", color: "#666" }}>
                      <span style={{ fontWeight: "bold" }}>Teléfono:</span> {location.clientPhone}
                    </p>
                  )}
                  {showAllFields && location.paymentMethod && (
                    <p style={{ fontSize: "11px", marginTop: "4px", color: "#666" }}>
                      <span style={{ fontWeight: "bold" }}>Pago:</span> {location.paymentMethod}
                    </p>
                  )}
                  {showAllFields && location.estimatedReadyTime && (
                    <p style={{ fontSize: "11px", marginTop: "4px", color: "#666" }}>
                      <span style={{ fontWeight: "bold" }}>Listo:</span> {new Date(location.estimatedReadyTime).toLocaleString('es-AR', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  )}
                  {location.vehicleType && (
                    <p style={{ fontSize: "11px", marginTop: "4px", color: "#666" }}>
                      <span style={{ fontWeight: "bold" }}>Vehículo:</span> {location.vehicleType}
                    </p>
                  )}
                  {location.on_shift !== undefined && (
                    <span
                      style={{
                        display: "inline-block",
                        padding: "2px 8px",
                        borderRadius: "12px",
                        fontSize: "10px",
                        fontWeight: "bold",
                        marginTop: "4px",
                        backgroundColor: location.on_shift ? "#d1fae5" : "#e5e7eb",
                        color: location.on_shift ? "#065f46" : "#374151",
                      }}
                    >
                      {location.on_shift ? "En turno" : "Fuera de turno"}
                    </span>
                  )}
                </div>
              </Popup>
            </Marker>
          )
        })}
        {currentLocation && (
          <Marker position={[currentLocation.lat, currentLocation.lon]} icon={createCustomIcon("current")}>
            <Popup>
              <b>Tu ubicación actual</b>
            </Popup>
          </Marker>
        )}
        {routes && routes.length > 0 && routes.map((route, index) => {
          // Validar que la ruta tenga los campos necesarios
          if (!route || !route.from || !route.to) {
            console.warn(`Ruta ${index} inválida: falta from o to`, route)
            return null
          }
          
          // Validar que from y to sean arrays válidos con 2 números
          if (!Array.isArray(route.from) || route.from.length !== 2 ||
              !Array.isArray(route.to) || route.to.length !== 2) {
            console.warn(`Ruta ${index} tiene from o to inválidos:`, route.from, route.to)
            return null
          }
          
          // Validar que los números sean válidos
          if (isNaN(route.from[0]) || isNaN(route.from[1]) ||
              isNaN(route.to[0]) || isNaN(route.to[1])) {
            console.warn(`Ruta ${index} tiene coordenadas NaN:`, route.from, route.to)
            return null
          }
          
          // Usar las posiciones de la ruta si están disponibles, sino usar línea recta
          let positions: [number, number][]
          
          if (route.positions && Array.isArray(route.positions) && route.positions.length > 0) {
            // Filtrar posiciones inválidas
            const validPositions = route.positions.filter((pos) => 
              pos && Array.isArray(pos) && pos.length === 2 && 
              typeof pos[0] === 'number' && typeof pos[1] === 'number' &&
              !isNaN(pos[0]) && !isNaN(pos[1])
            )
            
            if (validPositions.length >= 2) {
              positions = validPositions as [number, number][]
            } else {
              // Fallback a línea recta si las posiciones de la ruta no son válidas
              console.warn(`Ruta ${index}: usando fallback a línea recta (posiciones inválidas)`)
              positions = [route.from, route.to]
            }
          } else {
            // Usar línea recta como fallback
            positions = [route.from, route.to]
          }
          
          // Asegurar que tenemos al menos 2 puntos válidos
          if (positions.length < 2) {
            console.warn(`Ruta ${index} tiene menos de 2 puntos después de validación, saltando`, positions)
            return null
          }
          
          return (
            <Polyline
              key={`route-${index}-${route.from[0]}-${route.from[1]}-${route.to[0]}-${route.to[1]}`}
              positions={positions}
              color={route.color || "#3b82f6"}
              weight={route.weight || 4}
              opacity={0.7}
              dashArray={route.dashArray}
            />
          )
        }).filter(Boolean)}
      </MapContainer>
    </div>
  )
}
