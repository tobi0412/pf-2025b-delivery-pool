"use client"

import { useCallback, useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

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
  const [hourlyRate, setHourlyRate] = useState("")
  const [alpha, setAlpha] = useState("0.5")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authFetch(`/api/pools/${poolId}`)
      if (!res.ok) return
      const p: PoolDetail = await res.json()
      setHourlyRate(p.hourly_rate != null ? String(p.hourly_rate) : "")
      setAlpha(p.cost_equal_share_ratio != null ? String(p.cost_equal_share_ratio) : "0.5")
    } finally {
      setLoading(false)
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    setSaving(true)
    setMessage(null)
    try {
      const res = await authFetch(`/api/pools/${poolId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hourly_rate: Number.parseFloat(hourlyRate),
          cost_equal_share_ratio: Number.parseFloat(alpha),
        }),
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(t || `Error ${res.status}`)
      }
      setMessage("Tarifa guardada (aplica al próximo período).")
      await load()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "No se pudo guardar")
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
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
        Tarifa horaria única y reparto α del costo logístico de la flota. El costo operativo de la plataforma se calcula automáticamente en la liquidación según el uso del período (pedidos, entregas, planificación).
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">Tarifa ($/hora)</Label>
          <Input
            type="number"
            min={0}
            step="100"
            value={hourlyRate}
            onChange={(e) => setHourlyRate(e.target.value)}
            disabled={!isAdmin}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">α reparto igual ({Math.round(Number.parseFloat(alpha || "0") * 100)}%)</Label>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={alpha}
            onChange={(e) => setAlpha(e.target.value)}
            disabled={!isAdmin}
            className="w-full"
          />
        </div>
      </div>
      {isAdmin && (
        <Button type="button" size="sm" disabled={saving} onClick={() => void save()}>
          {saving ? "Guardando…" : "Guardar tarifa"}
        </Button>
      )}
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
    </Card>
  )
}
