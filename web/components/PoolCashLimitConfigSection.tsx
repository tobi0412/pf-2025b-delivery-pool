"use client"

import { useCallback, useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type PoolDetail = {
  cash_limit_default: number | null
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
    setSaving(true)
    setMessage(null)
    try {
      const res = await authFetch(`/api/pools/${poolId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cash_limit_default: amount }),
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(t || `Error ${res.status}`)
      }
      setMessage(`Tope guardado (${formatMoney(amount)}). Se propagó a los repartidores del pool.`)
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
      <Button type="button" size="sm" disabled={saving} onClick={() => void save()}>
        {saving ? "Guardando…" : "Guardar tope"}
      </Button>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
    </Card>
  )
}
