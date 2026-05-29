"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Pencil } from "lucide-react"
import { GeoapifyGeocoderAutocomplete } from "@geoapify/react-geocoder-autocomplete"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { latLonFromGeoapifyPlace } from "@/lib/geoapify-place"
import type { PoolGeoCircle } from "@/lib/public-pool-geo"

export type BusinessDetail = {
  id: number
  name: string
  address: string
  email: string | null
  phone: string | null
  active: boolean | null
  pool_id: number | null
  latitude?: number | null
  longitude?: number | null
  pool_center_latitude?: number | null
  pool_center_longitude?: number | null
  pool_operation_radius_meters?: number | null
  payout_cbu?: string | null
  payout_alias?: string | null
}

type FormState = {
  name: string
  address: string
  email: string
  phone: string
  payout_cbu: string
  payout_alias: string
  latitude: number | null
  longitude: number | null
}

type Props = {
  business: BusinessDetail | null
  open: boolean
  onOpenChange: (open: boolean) => void
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  geoapifyApiKey: string
  onSaved: () => void
}

function poolCircleFromBusiness(b: BusinessDetail | null): PoolGeoCircle | null {
  if (!b?.pool_id) return null
  const lat = b.pool_center_latitude
  const lon = b.pool_center_longitude
  const r = b.pool_operation_radius_meters
  if (lat == null || lon == null || r == null || r <= 0) return null
  return { lat, lon, radiusMeters: r }
}

export default function EditBusinessProfileDialog({
  business,
  open,
  onOpenChange,
  authFetch,
  geoapifyApiKey,
  onSaved,
}: Props) {
  const [form, setForm] = useState<FormState>({
    name: "",
    address: "",
    email: "",
    phone: "",
    payout_cbu: "",
    payout_alias: "",
    latitude: null,
    longitude: null,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const poolFilter = useMemo(() => poolCircleFromBusiness(business), [business])

  const resetForm = useCallback(() => {
    if (!business) return
    setForm({
      name: business.name ?? "",
      address: business.address ?? "",
      email: business.email ?? "",
      phone: business.phone ?? "",
      payout_cbu: business.payout_cbu ?? "",
      payout_alias: business.payout_alias ?? "",
      latitude: business.latitude ?? null,
      longitude: business.longitude ?? null,
    })
    setError(null)
  }, [business])

  useEffect(() => {
    if (open) resetForm()
  }, [open, resetForm])

  const handlePlaceSelect = (value: unknown | null) => {
    const formatted =
      value && typeof value === "object" && "properties" in value
        ? (value as { properties?: { formatted?: string } }).properties?.formatted
        : undefined
    if (!formatted) return
    const ll = latLonFromGeoapifyPlace(value)
    setForm((prev) => ({
      ...prev,
      address: formatted,
      latitude: ll?.lat ?? null,
      longitude: ll?.lon ?? null,
    }))
  }

  const handleSubmit = async () => {
    if (!business) return
    if (!form.name.trim() || !form.address.trim() || !form.payout_cbu.trim()) {
      setError("Nombre, dirección y CBU son obligatorios.")
      return
    }
    const normalizedCbu = form.payout_cbu.replace(/\s+/g, "")
    if (!/^\d{22}$/.test(normalizedCbu)) {
      setError("El CBU debe tener 22 dígitos.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        address: form.address.trim(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        payout_cbu: normalizedCbu,
        payout_alias: form.payout_alias.trim() || null,
        active: business.active !== false,
        pool_id: business.pool_id,
      }
      if (form.latitude != null && form.longitude != null) {
        payload.latitude = form.latitude
        payload.longitude = form.longitude
      }
      const res = await authFetch(`/api/businesses/${business.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        setError((await res.text()) || `Error ${res.status}`)
        return
      }
      onOpenChange(false)
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
        <div className="border-b border-border/60 bg-gradient-to-br from-primary/[0.05] via-card to-secondary/[0.05] px-6 py-5">
          <DialogHeader className="space-y-2 text-left">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <Pencil className="h-5 w-5 text-primary" />
            </div>
            <DialogTitle>Editar comercio</DialogTitle>
            <DialogDescription>
              Actualizá nombre, dirección y datos de contacto del local. El correo de acceso a la
              app no se modifica acá.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="grid gap-4 px-6 py-5">
          {error ? (
            <p className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="edit-name">Nombre del comercio</Label>
            <Input
              id="edit-name"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Nombre del local"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-address">Dirección</Label>
            {geoapifyApiKey ? (
              <div className="geoapify-autocomplete-wrapper">
                <GeoapifyGeocoderAutocomplete
                  placeholder="Buscar dirección…"
                  value={form.address}
                  placeSelect={handlePlaceSelect}
                  skipIcons={false}
                  lang="es"
                  countryCodes={["ar"]}
                  limit={5}
                  allowNonVerifiedStreet={false}
                  filterByCircle={
                    poolFilter
                      ? {
                          lat: poolFilter.lat,
                          lon: poolFilter.lon,
                          radiusMeters: poolFilter.radiusMeters,
                        }
                      : undefined
                  }
                />
              </div>
            ) : (
              <Input
                id="edit-address"
                value={form.address}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    address: e.target.value,
                    latitude: null,
                    longitude: null,
                  }))
                }
              />
            )}
            {business?.pool_id != null ? (
              <p className="text-xs text-muted-foreground">
                La dirección debe quedar dentro del radio de tu cooperativa.
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-email">Correo de contacto del comercio</Label>
            <Input
              id="edit-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-phone">Teléfono</Label>
            <Input
              id="edit-phone"
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-payout-cbu">CBU de cobro</Label>
              <Input
                id="edit-payout-cbu"
                inputMode="numeric"
                maxLength={22}
                value={form.payout_cbu}
                onChange={(e) => setForm((p) => ({ ...p, payout_cbu: e.target.value }))}
                placeholder="0000000000000000000000"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-payout-alias">Alias de cobro</Label>
              <Input
                id="edit-payout-alias"
                value={form.payout_alias}
                onChange={(e) => setForm((p) => ({ ...p, payout_alias: e.target.value }))}
                placeholder="mi.alias.mp"
              />
            </div>
          </div>
        </div>

        <DialogFooter className="border-t border-border/60 bg-muted/20 px-6 py-4">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" disabled={saving || !business} onClick={() => void handleSubmit()}>
            {saving ? "Guardando…" : "Guardar cambios"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
