"use client"

import { useCallback, useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type PoolDetail = {
  operation_radius_meters: number | null
}

type Props = {
  poolId: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
}

function formatKm(meters: number | null | undefined): string {
  if (meters == null) return "—"
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`
  return `${meters} m`
}

export default function PoolRadiusConfigSection({ poolId, authFetch }: Props) {
  const [radius, setRadius] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authFetch(`/api/pools/${poolId}`)
      if (!res.ok) return
      const p: PoolDetail = await res.json()
      setRadius(p.operation_radius_meters != null ? String(p.operation_radius_meters) : "50000")
    } finally {
      setLoading(false)
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    const meters = Number(radius)
    if (!Number.isFinite(meters) || meters < 100) {
      setMessage("El radio debe ser al menos 100 metros.")
      return
    }
    setSaving(true)
    setMessage(null)
    try {
      const res = await authFetch(`/api/pools/${poolId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operation_radius_meters: meters }),
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(t || `Error ${res.status}`)
      }
      setMessage(`Radio guardado (${formatKm(meters)}).`)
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
        <p className="text-sm text-muted-foreground">Cargando radio operativo…</p>
      </Card>
    )
  }

  return (
    <Card className="p-4 space-y-3">
      <h3 className="text-lg font-semibold">Radio operativo</h3>
      <p className="text-xs text-muted-foreground">
        Distancia máxima desde el centro del pool para asignar pedidos y repartidores.
      </p>
      <div className="space-y-1 max-w-xs">
        <Label className="text-xs">Radio (metros)</Label>
        <Input
          type="number"
          min={100}
          step={1000}
          value={radius}
          onChange={(e) => setRadius(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Actual: {formatKm(Number(radius) || null)} — ej. 50000 = 50 km
        </p>
      </div>
      <Button type="button" size="sm" disabled={saving} onClick={() => void save()}>
        {saving ? "Guardando…" : "Guardar radio"}
      </Button>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
    </Card>
  )
}
