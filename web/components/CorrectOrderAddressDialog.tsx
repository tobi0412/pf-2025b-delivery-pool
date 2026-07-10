"use client"

import { useCallback, useEffect, useReducer } from "react"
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
import {
  correctOrderAddressFormReducer,
  correctOrderAddressGeoReducer,
  createInitialCorrectOrderAddressFormState,
  initialCorrectOrderAddressGeoState,
} from "@/components/correct-order-address-dialog-state"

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
  const [form, dispatchForm] = useReducer(
    correctOrderAddressFormReducer,
    {
      address: order.destination_address,
      lat: order.destination_latitude ?? null,
      lon: order.destination_longitude ?? null,
    },
    ({ address, lat, lon }) => createInitialCorrectOrderAddressFormState(address, lat, lon),
  )
  const [geo, dispatchGeo] = useReducer(correctOrderAddressGeoReducer, initialCorrectOrderAddressGeoState)

  useEffect(() => {
    if (!open) return
    dispatchForm({
      type: "reset_from_order",
      address: order.destination_address,
      lat: order.destination_latitude ?? null,
      lon: order.destination_longitude ?? null,
    })
  }, [open, order.destination_address, order.destination_latitude, order.destination_longitude])

  useEffect(() => {
    if (!open || !order.business.id) {
      dispatchGeo({ type: "reset" })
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
        let filter = null
        if (
          pcLat != null &&
          pcLon != null &&
          pr != null &&
          Number.isFinite(pcLat) &&
          Number.isFinite(pcLon) &&
          Number.isFinite(pr) &&
          pr > 0
        ) {
          filter = { lat: pcLat, lon: pcLon, radiusMeters: pr }
        }
        if (business.latitude != null && business.longitude != null) {
          if (!cancelled) {
            dispatchGeo({
              type: "set_business_context",
              location: { lat: business.latitude, lon: business.longitude },
              filter,
            })
          }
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
            dispatchGeo({
              type: "set_business_context",
              location: { lat: resolved.coords[0], lon: resolved.coords[1] },
              filter,
            })
          }
        }
      } catch {
        if (!cancelled) dispatchGeo({ type: "reset" })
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
    dispatchForm({
      type: "set_place",
      address: formatted,
      lat: ll?.lat ?? null,
      lon: ll?.lon ?? null,
    })
  }, [])

  const handleManualAddressChange = (value: string) => {
    dispatchForm({ type: "set_manual_address", address: value })
  }

  const submit = useCallback(async () => {
    const trimmed = form.address.trim()
    if (!trimmed) {
      dispatchForm({ type: "set_error", error: "Ingresá la nueva dirección de entrega." })
      return
    }

    dispatchForm({ type: "submit_start" })
    try {
      let nextLat = form.lat
      let nextLon = form.lon
      if ((nextLat == null || nextLon == null) && geoapifyApiKey) {
        const resolved = await resolveMapPositionWithOptionalGeocode({
          address: trimmed,
          latitude: nextLat,
          longitude: nextLon,
          apiKey: geoapifyApiKey,
        })
        if (!resolved) {
          dispatchForm({
            type: "set_error",
            error: "No pudimos ubicar esa dirección. Elegila del autocompletado o probá otra.",
          })
          return
        }
        nextLat = resolved.coords[0]
        nextLon = resolved.coords[1]
      }
      if (nextLat == null || nextLon == null) {
        dispatchForm({
          type: "set_error",
          error: "Seleccioná una dirección del autocompletado para confirmar la ubicación.",
        })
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
      dispatchForm({
        type: "set_error",
        error: e instanceof Error ? e.message : "No se pudo actualizar la dirección",
      })
    } finally {
      dispatchForm({ type: "submit_end" })
    }
  }, [form.address, form.lat, form.lon, authFetch, geoapifyApiKey, onOpenChange, onUpdated, order.id])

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
                  value={form.address}
                  placeSelect={handlePlaceSelect}
                  skipIcons={false}
                  lang="es"
                  filterByCountryCode={["ar"]}
                  limit={5}
                  allowNonVerifiedStreet={false}
                  filterByCircle={
                    geo.poolDestinationFilter
                      ? {
                          lat: geo.poolDestinationFilter.lat,
                          lon: geo.poolDestinationFilter.lon,
                          radiusMeters: geo.poolDestinationFilter.radiusMeters,
                        }
                      : undefined
                  }
                  biasByCircle={
                    geo.poolDestinationFilter
                      ? undefined
                      : geo.businessLocation
                        ? {
                            lat: geo.businessLocation.lat,
                            lon: geo.businessLocation.lon,
                            radiusMeters: 50000,
                          }
                        : undefined
                  }
                />
              </div>
            ) : (
              <Input
                id="correct-order-address"
                value={form.address}
                onChange={(e) => handleManualAddressChange(e.target.value)}
                placeholder="Calle, número, barrio..."
              />
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Elegí una sugerencia del buscador para que el repartidor reciba la ubicación exacta en el mapa.
            </p>
          </div>

          {form.error ? <p className="text-sm text-destructive">{form.error}</p> : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={form.submitting}>
            Cancelar
          </Button>
          <Button type="button" disabled={form.submitting || !form.address.trim()} onClick={() => void submit()}>
            {form.submitting ? "Guardando…" : "Guardar y avisar al repartidor"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
