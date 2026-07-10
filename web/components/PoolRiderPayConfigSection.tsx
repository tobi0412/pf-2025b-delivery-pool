"use client"

import { useCallback, useEffect, useReducer } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  initialPoolRiderPayConfigState,
  poolRiderPayConfigReducer,
} from "@/components/pool-rider-pay-config-section-state"

type PoolDetail = {
  id: number
  hourly_rate: number | null
  cost_equal_share_ratio: number | null
}

type Props = {
  poolId: number
  isAdmin: boolean
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
}

export default function PoolRiderPayConfigSection({ poolId, isAdmin, authFetch }: Props) {
  const [state, dispatch] = useReducer(poolRiderPayConfigReducer, initialPoolRiderPayConfigState)

  const load = useCallback(async () => {
    dispatch({ type: "load_start" })
    try {
      const res = await authFetch(`/api/pools/${poolId}`)
      if (!res.ok) return
      const p: PoolDetail = await res.json()
      dispatch({
        type: "load_success",
        hourlyRate: p.hourly_rate != null ? String(p.hourly_rate) : "",
        alpha: p.cost_equal_share_ratio != null ? String(p.cost_equal_share_ratio) : "0.5",
      })
    } finally {
      dispatch({ type: "load_end" })
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    dispatch({ type: "save_start" })
    try {
      const res = await authFetch(`/api/pools/${poolId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hourly_rate: Number.parseFloat(state.hourlyRate),
          cost_equal_share_ratio: Number.parseFloat(state.alpha),
        }),
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(t || `Error ${res.status}`)
      }
      dispatch({ type: "save_end", message: "Tarifa guardada (aplica al próximo período)." })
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
        <p className="text-sm text-muted-foreground">Cargando tarifa del pool…</p>
      </Card>
    )
  }

  return (
    <Card className="p-4 space-y-3">
      <h3 className="text-lg font-semibold">Honorarios del pool</h3>
      <p className="text-xs text-muted-foreground">
        Tarifa horaria única y reparto α entre tramo igualitario y dinámico por pedidos.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`pool-${poolId}-hourly-rate`} className="text-xs">Tarifa ($/hora)</Label>
          <Input
            id={`pool-${poolId}-hourly-rate`}
            type="number"
            min={0}
            step="100"
            value={state.hourlyRate}
            onChange={(e) => dispatch({ type: "set_hourly_rate", hourlyRate: e.target.value })}
            disabled={!isAdmin}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`pool-${poolId}-equal-share`} className="text-xs">
            α reparto igual ({Math.round(Number.parseFloat(state.alpha || "0") * 100)}%)
          </Label>
          <input
            id={`pool-${poolId}-equal-share`}
            aria-label="Reparto igualitario"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={state.alpha}
            onChange={(e) => dispatch({ type: "set_alpha", alpha: e.target.value })}
            disabled={!isAdmin}
            className="w-full"
          />
        </div>
      </div>
      {isAdmin && (
        <Button type="button" size="sm" disabled={state.saving} onClick={() => void save()}>
          {state.saving ? "Guardando…" : "Guardar tarifa"}
        </Button>
      )}
      {state.message && <p className="text-sm text-muted-foreground">{state.message}</p>}
    </Card>
  )
}
