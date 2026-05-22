"use client"

import { useCallback, useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"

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
  const [openForRequests, setOpenForRequests] = useState(true)
  const [maxRiders, setMaxRiders] = useState("")
  const [maxBusinesses, setMaxBusinesses] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authFetch(`/api/pools/${poolId}`)
      if (!res.ok) return
      const p: PoolDetail = await res.json()
      setOpenForRequests(p.open_for_requests !== false)
      setMaxRiders(p.max_riders != null ? String(p.max_riders) : "")
      setMaxBusinesses(p.max_businesses != null ? String(p.max_businesses) : "")
    } finally {
      setLoading(false)
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    const ridersRaw = maxRiders.trim()
    const businessesRaw = maxBusinesses.trim()
    let max_riders: number | null = null
    let max_businesses: number | null = null
    if (ridersRaw !== "") {
      const parsed = Number(ridersRaw)
      if (!Number.isFinite(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
        setMessage("max_riders debe ser un entero positivo o vacío (sin límite).")
        return
      }
      max_riders = parsed
    }
    if (businessesRaw !== "") {
      const parsed = Number(businessesRaw)
      if (!Number.isFinite(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
        setMessage("max_businesses debe ser un entero positivo o vacío (sin límite).")
        return
      }
      max_businesses = parsed
    }
    setSaving(true)
    setMessage(null)
    try {
      const res = await authFetch(`/api/pools/${poolId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          open_for_requests: openForRequests,
          max_riders,
          max_businesses,
        }),
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(t || `Error ${res.status}`)
      }
      setMessage("Configuración de discovery guardada.")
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
          checked={openForRequests}
          onCheckedChange={(v) => setOpenForRequests(v === true)}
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
            value={maxRiders}
            onChange={(e) => setMaxRiders(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Cupo máximo comercios (opcional)</Label>
          <Input
            type="number"
            min={1}
            step={1}
            placeholder="Sin límite"
            value={maxBusinesses}
            onChange={(e) => setMaxBusinesses(e.target.value)}
          />
        </div>
      </div>
      <Button type="button" size="sm" disabled={saving} onClick={() => void save()}>
        {saving ? "Guardando…" : "Guardar"}
      </Button>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
    </Card>
  )
}
