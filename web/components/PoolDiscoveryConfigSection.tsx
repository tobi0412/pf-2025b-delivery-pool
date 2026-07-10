"use client"

import { useCallback, useEffect, useReducer } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
  initialPoolDiscoveryConfigState,
  poolDiscoveryConfigReducer,
} from "@/components/pool-discovery-config-section-state"

type PoolDetail = {
  open_for_requests: boolean | null
  max_riders: number | null
  max_businesses: number | null
}

type Props = {
  poolId: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
}

export default function PoolDiscoveryConfigSection({ poolId, authFetch }: Props) {
  const [state, dispatch] = useReducer(poolDiscoveryConfigReducer, initialPoolDiscoveryConfigState)

  const load = useCallback(async () => {
    dispatch({ type: "load_start" })
    try {
      const res = await authFetch(`/api/pools/${poolId}`)
      if (!res.ok) return
      const p: PoolDetail = await res.json()
      dispatch({
        type: "load_success",
        openForRequests: p.open_for_requests !== false,
        maxRiders: p.max_riders != null ? String(p.max_riders) : "",
        maxBusinesses: p.max_businesses != null ? String(p.max_businesses) : "",
      })
    } finally {
      dispatch({ type: "load_end" })
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    const ridersRaw = state.maxRiders.trim()
    const businessesRaw = state.maxBusinesses.trim()
    let max_riders: number | null = null
    let max_businesses: number | null = null
    if (ridersRaw !== "") {
      const parsed = Number(ridersRaw)
      if (!Number.isFinite(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
        dispatch({ type: "save_end", message: "max_riders debe ser un entero positivo o vacío (sin límite)." })
        return
      }
      max_riders = parsed
    }
    if (businessesRaw !== "") {
      const parsed = Number(businessesRaw)
      if (!Number.isFinite(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
        dispatch({ type: "save_end", message: "max_businesses debe ser un entero positivo o vacío (sin límite)." })
        return
      }
      max_businesses = parsed
    }
    dispatch({ type: "save_start" })
    try {
      const res = await authFetch(`/api/pools/${poolId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          open_for_requests: state.openForRequests,
          max_riders,
          max_businesses,
        }),
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(t || `Error ${res.status}`)
      }
      dispatch({ type: "save_end", message: "Configuración de discovery guardada." })
      await load()
    } catch (e) {
      dispatch({
        type: "save_end",
        message: e instanceof Error ? e.message : "No se pudo guardar",
      })
    }
  }

  if (state.loading) {
    return (
      <Card className="p-4">
        <p className="text-sm text-muted-foreground">Cargando discovery…</p>
      </Card>
    )
  }

  return (
    <Card className="p-4 space-y-3">
      <h3 className="text-lg font-semibold">Solicitudes públicas</h3>
      <p className="text-xs text-muted-foreground">
        Permite que repartidores y comercios cercanos soliciten ingreso sin invitación por token.
      </p>
      <div className="flex items-center gap-2">
        <Checkbox
          id="open-for-requests"
          checked={state.openForRequests}
          onCheckedChange={(v) => dispatch({ type: "set_open_for_requests", openForRequests: v === true })}
        />
        <Label htmlFor="open-for-requests" className="text-sm">
          Aceptar solicitudes de ingreso
        </Label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">Cupo máximo repartidores (opcional)</Label>
          <Input
            type="number"
            min={1}
            step={1}
            placeholder="Sin límite"
            value={state.maxRiders}
            onChange={(e) => dispatch({ type: "set_max_riders", maxRiders: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Cupo máximo comercios (opcional)</Label>
          <Input
            type="number"
            min={1}
            step={1}
            placeholder="Sin límite"
            value={state.maxBusinesses}
            onChange={(e) => dispatch({ type: "set_max_businesses", maxBusinesses: e.target.value })}
          />
        </div>
      </div>
      <Button type="button" size="sm" disabled={state.saving} onClick={() => void save()}>
        {state.saving ? "Guardando…" : "Guardar"}
      </Button>
      {state.message && <p className="text-sm text-muted-foreground">{state.message}</p>}
    </Card>
  )
}
