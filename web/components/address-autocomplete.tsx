"use client"

import { useState, useEffect, useRef } from "react"
import { Input } from "@/components/ui/input"
import { MapPin, Loader2 } from "lucide-react"

interface AddressSuggestion {
  display_name: string
  lat: string
  lon: string
  distance?: number // Distancia en metros desde el comercio
}

interface AddressAutocompleteProps {
  value: string
  onChange: (value: string) => void
  onSelect: (address: string, lat?: number, lon?: number) => void
  placeholder?: string
  comercioAddress?: string // Dirección del comercio para calcular distancias
  required?: boolean
  className?: string
}

// Función para calcular distancia usando fórmula de Haversine
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3 // Radio de la Tierra en metros
  const φ1 = (lat1 * Math.PI) / 180
  const φ2 = (lat2 * Math.PI) / 180
  const Δφ = ((lat2 - lat1) * Math.PI) / 180
  const Δλ = ((lon2 - lon1) * Math.PI) / 180

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

  return R * c // Distancia en metros
}

// Función para geocodificar una dirección
async function geocodeAddress(address: string): Promise<{ lat: number; lon: number } | null> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1&countrycodes=ar`,
      {
        headers: {
          "User-Agent": "DeliveryPool/1.0",
        },
      },
    )

    if (!response.ok) return null

    const data = await response.json()
    if (data && data.length > 0) {
      return {
        lat: parseFloat(data[0].lat),
        lon: parseFloat(data[0].lon),
      }
    }
    return null
  } catch {
    return null
  }
}

export function AddressAutocomplete({
  value,
  onChange,
  onSelect,
  placeholder = "Buscar dirección...",
  comercioAddress,
  required = false,
  className = "",
}: AddressAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [loading, setLoading] = useState(false)
  const [comercioCoords, setComercioCoords] = useState<{ lat: number; lon: number } | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Geocodificar dirección del comercio cuando cambia
  useEffect(() => {
    const getComercioCoords = async () => {
      if (comercioAddress) {
        const coords = await geocodeAddress(comercioAddress)
        setComercioCoords(coords)
      } else {
        setComercioCoords(null)
      }
    }

    getComercioCoords()
  }, [comercioAddress])

  // Buscar sugerencias cuando el usuario escribe
  useEffect(() => {
    const searchAddresses = async () => {
      if (value.length < 3) {
        setSuggestions([])
        setShowSuggestions(false)
        return
      }

      setLoading(true)
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(value)}&limit=10&countrycodes=ar&addressdetails=1`,
          {
            headers: {
              "User-Agent": "DeliveryPool/1.0",
            },
          },
        )

        if (!response.ok) {
          setSuggestions([])
          return
        }

        const data = await response.json()

        // Calcular distancias si tenemos coordenadas del comercio
        let suggestionsWithDistance: AddressSuggestion[] = data.map((item: any) => ({
          display_name: item.display_name,
          lat: item.lat,
          lon: item.lon,
        }))

        if (comercioCoords) {
          const MAX_DISTANCE_KM = 20 // Radio máximo de 20 km
          const MAX_DISTANCE_METERS = MAX_DISTANCE_KM * 1000

          suggestionsWithDistance = suggestionsWithDistance
            .map((suggestion) => {
              const distance = calculateDistance(
                comercioCoords.lat,
                comercioCoords.lon,
                parseFloat(suggestion.lat),
                parseFloat(suggestion.lon),
              )
              return {
                ...suggestion,
                distance,
              }
            })
            .filter((suggestion) => suggestion.distance <= MAX_DISTANCE_METERS) // Filtrar direcciones fuera del radio

          // Ordenar por distancia (más cercanas primero)
          suggestionsWithDistance.sort((a, b) => (a.distance || 0) - (b.distance || 0))
        }

        setSuggestions(suggestionsWithDistance)
        setShowSuggestions(true)
      } catch (err) {
        console.error("Error buscando direcciones:", err)
        setSuggestions([])
      } finally {
        setLoading(false)
      }
    }

    const debounceTimer = setTimeout(searchAddresses, 300) // Debounce de 300ms
    return () => clearTimeout(debounceTimer)
  }, [value, comercioCoords])

  // Cerrar sugerencias al hacer click fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowSuggestions(false)
      }
    }

    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const handleSelect = (suggestion: AddressSuggestion) => {
    onChange(suggestion.display_name)
    onSelect(suggestion.display_name, parseFloat(suggestion.lat), parseFloat(suggestion.lon))
    setShowSuggestions(false)
  }

  const formatDistance = (meters: number) => {
    if (meters < 1000) {
      return `${Math.round(meters)} m`
    }
    return `${(meters / 1000).toFixed(1)} km`
  }

  return (
    <div ref={wrapperRef} className="relative w-full">
      <div className="relative">
        <Input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => value.length >= 3 && setShowSuggestions(true)}
          placeholder={placeholder}
          required={required}
          className={className}
        />
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        )}
      </div>

      {showSuggestions && (
        <div className="absolute z-50 w-full mt-1 bg-card border-2 border-primary/30 rounded-lg shadow-lg max-h-64 overflow-y-auto">
          {suggestions.length > 0 ? (
            suggestions.map((suggestion, index) => (
              <button
                key={`${suggestion.lat}-${suggestion.lon}-${index}`}
                type="button"
                onClick={() => handleSelect(suggestion)}
                className="w-full text-left px-4 py-3 hover:bg-muted/50 transition-colors border-b border-muted/30 last:border-b-0 flex items-start gap-3"
              >
                <MapPin className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{suggestion.display_name}</p>
                  {suggestion.distance !== undefined && (
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                      <span>📏</span>
                      <span className="font-semibold text-primary">{formatDistance(suggestion.distance)}</span>
                      <span>desde el local</span>
                    </p>
                  )}
                </div>
              </button>
            ))
          ) : (
            <div className="px-4 py-3 text-sm text-muted-foreground text-center">
              {comercioCoords ? (
                <p>No se encontraron direcciones dentro de 20 km del local</p>
              ) : (
                <p>Escribe al menos 3 caracteres para buscar</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

