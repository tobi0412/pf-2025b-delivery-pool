"use client"

import { useCallback, useEffect, useState } from "react"
import { GeoapifyGeocoderAutocomplete } from "@geoapify/react-geocoder-autocomplete"
import { MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { ActiveOrder } from "@/lib/active-order"
import { latLonFromGeoapifyPlace } from "@/lib/geoapify-place"
import { resolveMapPositionWithOptionalGeocode } from "@/lib/resolve-map-position"
import { apiFetch } from "@/lib/api-client"
import type { PoolGeoCircle } from "@/lib/public-pool-geo"

type Props = {
  order: ActiveOrder
  open: boolean
  onOpenChange: (open: boolean) => void
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  onUpdated: () => void | Promise<void>
  geoapifyApiKey: string
  apiBaseUrl: string
}

export function CorrectOrderAddressDialog({
  order,
  open,
  onOpenChange,
  authFetch,
  onUpdated,
  geoapifyApiKey,
  apiBaseUrl,
}: Props) {
  const [address, setAddress] = useState(order.destination_address)
  const [lat, setLat] = useState<number | null>(order.destination_latitude ?? null)
  const [lon, setLon] = useState<number | null>(order.destination_longitude ?? null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [businessLocation, setBusinessLocation] = useState<{ lat: number; lon: number } | null>(null)
  const [poolDestinationFilter, setPoolDestinationFilter] = useState<PoolGeoCircle | null>(null)

  useEffect(() => {
    if (!open) return
    setAddress(order.destination_address)
    setLat(order.destination_latitude ?? null)
    setLon(order.destination_longitude ?? null)
    setError(null)
  }, [open, order.destination_address, order.destination_latitude, order.destination_longitude])

  useEffect(() => {
    if (!open || !order.business.id) {
      setBusinessLocation(null)
      setPoolDestinationFilter(null)
      return
    }

    let cancelled = false
    void (async () => {
      try {
        const response = await apiFetch(`/api/businesses/${order.business.id}`, {}, { baseUrl: apiBaseUrl })
        if (!response.ok || cancelled) return
        const business = (await response.json()) as {
          address?: string
          latitude?: number | null
          longitude?: number | null
          pool_center_latitude?: number | null
          pool_center_longitude?: number | null
          pool_operation_radius_meters?: number | null
        }
        const pcLat = business.pool_center_latitude
        const pcLon = business.pool_center_longitude
        const pr = business.pool_operation_radius_meters
        if (
          pcLat != null &&
          pcLon != null &&
          pr != null &&
          Number.isFinite(pcLat) &&
          Number.isFinite(pcLon) &&
          Number.isFinite(pr) &&
          pr > 0
        ) {
          setPoolDestinationFilter({ lat: pcLat, lon: pcLon, radiusMeters: pr })
        } else {
          setPoolDestinationFilter(null)
        }
        if (business.latitude != null && business.longitude != null) {
          setBusinessLocation({ lat: business.latitude, lon: business.longitude })
          return
        }
        if (geoapifyApiKey && business.address) {
          const resolved = await resolveMapPositionWithOptionalGeocode({
            address: business.address,
            latitude: business.latitude,
            longitude: business.longitude,
            apiKey: geoapifyApiKey,
          })
          if (resolved && !cancelled) {
            setBusinessLocation({ lat: resolved.coords[0], lon: resolved.coords[1] })
          }
        }
      } catch {
        if (!cancelled) {
          setBusinessLocation(null)
          setPoolDestinationFilter(null)
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [open, order.business.id, apiBaseUrl, geoapifyApiKey])

  const handlePlaceSelect = useCallback((value: unknown) => {
    const props = (value as { properties?: { formatted?: string } })?.properties
    const formatted = props?.formatted ?? ""
    const ll = latLonFromGeoapifyPlace(value)
    setAddress(formatted)
    setLat(ll?.lat ?? null)
    setLon(ll?.lon ?? null)
    setError(null)
  }, [])

  const handleManualAddressChange = (value: string) => {
    setAddress(value)
    setLat(null)
    setLon(null)
    setError(null)
  }

  const submit = useCallback(async () => {
    const trimmed = address.trim()
    if (!trimmed) {
      setError("Ingresá la nueva dirección de entrega.")
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      let nextLat = lat
      let nextLon = lon
      if ((nextLat == null || nextLon == null) && geoapifyApiKey) {
        const resolved = await resolveMapPositionWithOptionalGeocode({
          address: trimmed,
          latitude: nextLat,
          longitude: nextLon,
          apiKey: geoapifyApiKey,
        })
        if (!resolved) {
          setError("No pudimos ubicar esa dirección. Elegila del autocompletado o probá otra.")
          return
        }
        nextLat = resolved.coords[0]
        nextLon = resolved.coords[1]
      }
      if (nextLat == null || nextLon == null) {
        setError("Seleccioná una dirección del autocompletado para confirmar la ubicación.")
        return
      }

      const res = await authFetch(`/api/orders/${order.id}/destination`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination_address: trimmed,
          destination_latitude: nextLat,
          destination_longitude: nextLon,
        }),
      })
      if (!res.ok) {
        let message = "No se pudo actualizar la dirección."
        const text = await res.text()
        if (text) {
          try {
            const body = JSON.parse(text) as { message?: string }
            if (body.message) message = body.message
          } catch {
            message = text
          }
        }
        throw new Error(message)
      }
      onOpenChange(false)
      await onUpdated()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar la dirección")
    } finally {
      setSubmitting(false)
    }
  }, [address, authFetch, geoapifyApiKey, lat, lon, onOpenChange, onUpdated, order.id])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            Corregir dirección — pedido #{order.id}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg border border-amber-300/50 bg-amber-50/80 px-3 py-2 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-100">
            <p className="font-medium">Dirección reportada como incorrecta</p>
            <p className="mt-1 text-xs opacity-90">{order.destination_address}</p>
            {order.incident_notes ? (
              <p className="mt-2 text-xs opacity-80">Notas del repartidor: {order.incident_notes}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="correct-order-address" className="mb-2 block text-sm font-medium">
              Nueva dirección de entrega
            </label>
            {geoapifyApiKey ? (
              <div className="geoapify-autocomplete-wrapper">
                <GeoapifyGeocoderAutocomplete
                  placeholder="Buscar dirección corregida..."
                  value={address}
                  placeSelect={handlePlaceSelect}
                  skipIcons={false}
                  lang="es"
                  filterByCountryCode={["ar"]}
                  limit={5}
                  allowNonVerifiedStreet={false}
                  filterByCircle={
                    poolDestinationFilter
                      ? {
                          lat: poolDestinationFilter.lat,
                          lon: poolDestinationFilter.lon,
                          radiusMeters: poolDestinationFilter.radiusMeters,
                        }
                      : undefined
                  }
                  biasByCircle={
                    poolDestinationFilter
                      ? undefined
                      : businessLocation
                        ? {
                            lat: businessLocation.lat,
                            lon: businessLocation.lon,
                            radiusMeters: 50000,
                          }
                        : undefined
                  }
                />
              </div>
            ) : (
              <Input
                id="correct-order-address"
                value={address}
                onChange={(e) => handleManualAddressChange(e.target.value)}
                placeholder="Calle, número, barrio..."
              />
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Elegí una sugerencia del buscador para que el repartidor reciba la ubicación exacta en el mapa.
            </p>
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="button" disabled={submitting || !address.trim()} onClick={() => void submit()}>
            {submitting ? "Guardando…" : "Guardar y avisar al repartidor"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
