"use client"

import { useEffect, useState } from "react"
import { Users } from "lucide-react"
import { GeoapifyGeocoderAutocomplete } from "@geoapify/react-geocoder-autocomplete"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { latLonFromGeoapifyPlace } from "@/lib/geoapify-place"

export type CreatePoolPayload = {
  name: string
  center_latitude: number
  center_longitude: number
  operation_radius_meters: number
  cash_limit_default: number
  active: true
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  busy: boolean
  disabled?: boolean
  geoapifyApiKey: string
  onSubmit: (payload: CreatePoolPayload) => Promise<void>
}

export function CreatePoolDialog({
  open,
  onOpenChange,
  busy,
  disabled = false,
  geoapifyApiKey,
  onSubmit,
}: Props) {
  const [name, setName] = useState("")
  const [centerAddress, setCenterAddress] = useState("")
  const [centerLat, setCenterLat] = useState<number | null>(null)
  const [centerLon, setCenterLon] = useState<number | null>(null)
  const [radius, setRadius] = useState("50000")
  const [cashLimit, setCashLimit] = useState("500000")
  const [validationError, setValidationError] = useState<string | null>(null)

  useEffect(() => {
    if (open) return
    setName("")
    setCenterAddress("")
    setCenterLat(null)
    setCenterLon(null)
    setRadius("50000")
    setCashLimit("500000")
    setValidationError(null)
  }, [open])

  const handlePlaceSelect = (value: unknown | null) => {
    const formatted =
      value && typeof value === "object" && "properties" in value
        ? (value as { properties?: { formatted?: string } }).properties?.formatted
        : undefined
    if (!formatted) return
    const coords = latLonFromGeoapifyPlace(value)
    setCenterAddress(formatted)
    setCenterLat(coords?.lat ?? null)
    setCenterLon(coords?.lon ?? null)
    setValidationError(null)
  }

  const handleSubmit = async () => {
    if (!name.trim()) {
      setValidationError("Nombre del pool obligatorio.")
      return
    }
    if (!centerAddress.trim() || centerLat == null || centerLon == null) {
      setValidationError("Seleccioná el centro operativo desde las sugerencias de dirección.")
      return
    }
    const operationRadius = Number(radius) || 50000
    const cashLimitDefault = Number(cashLimit) || 500000
    if (operationRadius < 100) {
      setValidationError("El radio operativo debe ser al menos 100 m.")
      return
    }
    setValidationError(null)
    await onSubmit({
      name: name.trim(),
      center_latitude: centerLat,
      center_longitude: centerLon,
      operation_radius_meters: operationRadius,
      cash_limit_default: cashLimitDefault,
      active: true,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <div className="border-b border-border/60 bg-gradient-to-br from-primary/[0.05] via-card to-secondary/[0.05] px-6 py-5">
          <DialogHeader className="space-y-2 text-left">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <Users className="h-5 w-5 text-primary" />
            </div>
            <DialogTitle>Crear pool cooperativo</DialogTitle>
            <DialogDescription>
              La cuenta admin gestiona el pool; los comercios se suman después por invitación o solicitud.
            </DialogDescription>
          </DialogHeader>
        </div>
        <div className="grid gap-4 px-6 py-5">
          <div className="space-y-2">
            <Label htmlFor="pname">Nombre del pool</Label>
            <Input
              id="pname"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Pool Centro"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pool-center-address">Centro operativo</Label>
            {geoapifyApiKey ? (
              <div className="geoapify-autocomplete-wrapper">
                <GeoapifyGeocoderAutocomplete
                  placeholder="Buscar dirección del centro del pool..."
                  value={centerAddress}
                  placeSelect={handlePlaceSelect}
                  skipIcons={false}
                  lang="es"
                  countryCodes={["ar"]}
                  limit={5}
                  allowNonVerifiedStreet={false}
                />
              </div>
            ) : (
              <Input
                id="pool-center-address"
                value={centerAddress}
                onChange={(e) => {
                  setCenterAddress(e.target.value)
                  setCenterLat(null)
                  setCenterLon(null)
                }}
                placeholder="Calle 123, Ciudad..."
              />
            )}
            <p className="text-xs text-muted-foreground">
              {geoapifyApiKey
                ? "Elegí una sugerencia para fijar el centro geográfico del pool."
                : "Configurá NEXT_PUBLIC_GEOAPIFY_API_KEY para autocompletado de direcciones."}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="rad">Radio operativo</Label>
            <Input
              id="rad"
              type="number"
              min={100}
              value={radius}
              onChange={(e) => setRadius(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">En metros (ej. 50000 = 50 km).</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="cash-limit">Tope de efectivo (ARS)</Label>
            <Input
              id="cash-limit"
              type="number"
              min={1}
              value={cashLimit}
              onChange={(e) => setCashLimit(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">Máximo en mano por repartidor (default $500.000).</p>
          </div>
          {validationError ? (
            <p className="text-sm text-destructive">{validationError}</p>
          ) : null}
        </div>
        <DialogFooter className="border-t border-border/60 bg-muted/20 px-6 py-4">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={busy || disabled}
            className="font-semibold shadow-md"
            onClick={() => void handleSubmit()}
          >
            Crear pool
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
