"use client"

import { useCallback, useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

type Config = {
  daily_cash_compensation_time: string
  daily_cash_compensation_timezone: string
  daily_compensation_grace_hours: number
  require_all_inbound_before_payout: boolean
  next_cut_at: string | null
  admin_payout_configured: boolean
}

type Props = {
  poolId: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
}

export default function PoolCashCompensationConfigSection({ poolId, authFetch }: Props) {
  const [config, setConfig] = useState<Config | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authFetch(`/api/pools/${poolId}/cash-compensation-config`)
      if (!res.ok) return
      const data = await res.json()
      setConfig({
        daily_cash_compensation_time: data.daily_cash_compensation_time,
        daily_cash_compensation_timezone: data.daily_cash_compensation_timezone,
        daily_compensation_grace_hours: data.daily_compensation_grace_hours,
        require_all_inbound_before_payout: data.require_all_inbound_before_payout,
        next_cut_at: data.next_cut_at,
        admin_payout_configured: data.admin_payout_configured,
      })
    } finally {
      setLoading(false)
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    if (!config) return
    setSaving(true)
    setMessage(null)
    try {
      const res = await authFetch(`/api/pools/${poolId}/cash-compensation-config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          daily_cash_compensation_time: config.daily_cash_compensation_time,
          daily_cash_compensation_timezone: config.daily_cash_compensation_timezone,
          daily_compensation_grace_hours: config.daily_compensation_grace_hours,
          require_all_inbound_before_payout: config.require_all_inbound_before_payout,
        }),
      })
      if (!res.ok) {
        const text = await res.text()
        throw new Error(text || `Error ${res.status}`)
      }
      const data = await res.json()
      setConfig({
        daily_cash_compensation_time: data.daily_cash_compensation_time,
        daily_cash_compensation_timezone: data.daily_cash_compensation_timezone,
        daily_compensation_grace_hours: data.daily_compensation_grace_hours,
        require_all_inbound_before_payout: data.require_all_inbound_before_payout,
        next_cut_at: data.next_cut_at,
        admin_payout_configured: data.admin_payout_configured,
      })
      setMessage("Configuración guardada")
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "No se pudo guardar")
    } finally {
      setSaving(false)
    }
  }

  if (loading || !config) {
    return (
      <Card className="p-4">
        <p className="text-sm text-muted-foreground">Cargando compensación diaria…</p>
      </Card>
    )
  }

  return (
    <Card className="p-4" data-testid="cash-compensation-config">
      <div className="space-y-1">
        <p className="text-sm font-bold">Compensación diaria de efectivo</p>
        <p className="text-xs text-muted-foreground">
          Corte diario automático con comprobantes entre comercios vía administrador del pool.
        </p>
      </div>

      {!config.admin_payout_configured ? (
        <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100">
          Completá el CBU del administrador desde Mi perfil para que los comercios puedan transferir efectivo.
        </p>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="daily-comp-time">Hora de corte</Label>
          <Input
            id="daily-comp-time"
            type="time"
            value={config.daily_cash_compensation_time?.slice(0, 5) ?? "23:00"}
            onChange={(e) =>
              setConfig((c) => (c ? { ...c, daily_cash_compensation_time: e.target.value + ":00" } : c))
            }
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="daily-comp-tz">Zona horaria</Label>
          <Input
            id="daily-comp-tz"
            value={config.daily_cash_compensation_timezone}
            onChange={(e) =>
              setConfig((c) => (c ? { ...c, daily_cash_compensation_timezone: e.target.value } : c))
            }
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="daily-comp-grace">Plazo comprobante (horas)</Label>
          <Input
            id="daily-comp-grace"
            type="number"
            min={1}
            value={config.daily_compensation_grace_hours}
            onChange={(e) =>
              setConfig((c) =>
                c ? { ...c, daily_compensation_grace_hours: Number(e.target.value) || 24 } : c,
              )
            }
            className="mt-1"
          />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <Label htmlFor="require-inbound">Exigir entradas aprobadas antes de pagar</Label>
        <Switch
          id="require-inbound"
          checked={config.require_all_inbound_before_payout}
          onCheckedChange={(checked) =>
            setConfig((c) => (c ? { ...c, require_all_inbound_before_payout: checked } : c))
          }
        />
      </div>

      {config.next_cut_at ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Próximo corte: {new Date(config.next_cut_at).toLocaleString("es-AR")}
        </p>
      ) : null}

      <div className="mt-4 flex items-center gap-3">
        <Button type="button" onClick={() => void save()} disabled={saving}>
          {saving ? "Guardando…" : "Guardar"}
        </Button>
        {message ? <span className="text-xs text-muted-foreground">{message}</span> : null}
      </div>
    </Card>
  )
}
