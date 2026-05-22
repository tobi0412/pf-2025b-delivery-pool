"use client"

import { useCallback, useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type PoolDetail = {
  cash_limit_default: number | null
  settlement_grace_hours: number | null
}

type Props = {
  poolId: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
}

function formatMoney(amount: number | null | undefined): string {
  if (amount == null) return "—"
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(amount)
}

export default function PoolCashLimitConfigSection({ poolId, authFetch }: Props) {
  const [limit, setLimit] = useState("")
  const [graceHours, setGraceHours] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authFetch(`/api/pools/${poolId}`)
      if (!res.ok) return
      const p: PoolDetail = await res.json()
      setLimit(p.cash_limit_default != null ? String(p.cash_limit_default) : "500000")
      setGraceHours(p.settlement_grace_hours != null ? String(p.settlement_grace_hours) : "")
    } finally {
      setLoading(false)
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    const amount = Number(limit)
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage("El tope debe ser un monto positivo.")
      return
    }
    const graceRaw = graceHours.trim()
    let settlement_grace_hours: number | null = null
    if (graceRaw !== "") {
      const parsed = Number(graceRaw)
      if (!Number.isFinite(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
        setMessage("Las horas de gracia deben ser un entero positivo o dejarse vacío (global).")
        return
      }
      settlement_grace_hours = parsed
    }
    setSaving(true)
    setMessage(null)
    try {
      const res = await authFetch(`/api/pools/${poolId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cash_limit_default: amount, settlement_grace_hours }),
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(t || `Error ${res.status}`)
      }
      setMessage(
        settlement_grace_hours != null
          ? `Tope y gracia guardados (${formatMoney(amount)}, ${settlement_grace_hours} h).`
          : `Tope guardado (${formatMoney(amount)}). Gracia: valor global del sistema.`
      )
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
        <p className="text-sm text-muted-foreground">Cargando tope de efectivo…</p>
      </Card>
    )
  }

  return (
    <Card className="p-4 space-y-3">
      <h3 className="text-lg font-semibold">Tope de efectivo</h3>
      <p className="text-xs text-muted-foreground">
        Máximo de efectivo en mano por repartidor. Al cambiar el valor se actualiza en todos los riders del pool.
      </p>
      <div className="space-y-1 max-w-xs">
        <Label className="text-xs">Tope default (ARS)</Label>
        <Input
          type="number"
          min={1}
          step={1000}
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">Actual: {formatMoney(Number(limit) || null)}</p>
      </div>
      <div className="space-y-1 max-w-xs">
        <Label className="text-xs">Horas de gracia rendición (opcional)</Label>
        <Input
          type="number"
          min={1}
          step={1}
          placeholder="Global del sistema"
          value={graceHours}
          onChange={(e) => setGraceHours(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Tiempo para rendir en el comercio sugerido antes del bloqueo. Vacío = usa la configuración global.
        </p>
      </div>
      <Button type="button" size="sm" disabled={saving} onClick={() => void save()}>
        {saving ? "Guardando…" : "Guardar"}
      </Button>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
    </Card>
  )
}
