"use client"

import { useEffect, useReducer } from "react"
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
import {
  createPoolDialogReducer,
  initialCreatePoolDialogState,
} from "@/components/pool/create-pool-dialog-state"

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
  const [state, dispatch] = useReducer(createPoolDialogReducer, initialCreatePoolDialogState)

  useEffect(() => {
    if (open) return
    dispatch({ type: "reset" })
  }, [open])

  const handlePlaceSelect = (value: unknown | null) => {
    const formatted =
      value && typeof value === "object" && "properties" in value
        ? (value as { properties?: { formatted?: string } }).properties?.formatted
        : undefined
    if (!formatted) return
    const coords = latLonFromGeoapifyPlace(value)
    dispatch({
      type: "set_place",
      address: formatted,
      lat: coords?.lat ?? null,
      lon: coords?.lon ?? null,
    })
  }

  const handleSubmit = async () => {
    if (!state.name.trim()) {
      dispatch({ type: "set_validation_error", error: "Nombre del pool obligatorio." })
      return
    }
    if (!state.centerAddress.trim() || state.centerLat == null || state.centerLon == null) {
      dispatch({
        type: "set_validation_error",
        error: "Seleccioná el centro operativo desde las sugerencias de dirección.",
      })
      return
    }
    const operationRadius = Number(state.radius) || 50000
    const cashLimitDefault = Number(state.cashLimit) || 500000
    if (operationRadius < 100) {
      dispatch({ type: "set_validation_error", error: "El radio operativo debe ser al menos 100 m." })
      return
    }
    dispatch({ type: "set_validation_error", error: null })
    await onSubmit({
      name: state.name.trim(),
      center_latitude: state.centerLat,
      center_longitude: state.centerLon,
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
              value={state.name}
              onChange={(e) => dispatch({ type: "set_name", name: e.target.value })}
              placeholder="Ej. Pool Centro"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pool-center-address">Centro operativo</Label>
            {geoapifyApiKey ? (
              <div className="geoapify-autocomplete-wrapper">
                <GeoapifyGeocoderAutocomplete
                  placeholder="Buscar dirección del centro del pool..."
                  value={state.centerAddress}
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
                value={state.centerAddress}
                onChange={(e) =>
                  dispatch({
                    type: "set_center_address",
                    address: e.target.value,
                    lat: null,
                    lon: null,
                  })
                }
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
              value={state.radius}
              onChange={(e) => dispatch({ type: "set_radius", radius: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">En metros (ej. 50000 = 50 km).</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="cash-limit">Tope de efectivo (ARS)</Label>
            <Input
              id="cash-limit"
              type="number"
              min={1}
              value={state.cashLimit}
              onChange={(e) => dispatch({ type: "set_cash_limit", cashLimit: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">Máximo en mano por repartidor (default $500.000).</p>
          </div>
          {state.validationError ? (
            <p className="text-sm text-destructive">{state.validationError}</p>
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
