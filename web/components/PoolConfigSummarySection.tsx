"use client"

import { useCallback, useEffect, useState } from "react"
import { Separator } from "@/components/ui/separator"
import { Banknote, Percent } from "lucide-react"

type PoolDetail = {
  hourly_rate: number | null
  cost_equal_share_ratio: number | null
}

type Props = {
  poolId: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
}

function formatMoney(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—"
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(n)
}

function formatAlpha(ratio: number | null | undefined): string {
  if (ratio == null || Number.isNaN(ratio)) return "—"
  const pct = Math.round(ratio * 100)
  return `${pct}% igualitario · ${100 - pct}% por pedidos`
}

export default function PoolConfigSummarySection({ poolId, authFetch }: Props) {
  const [pool, setPool] = useState<PoolDetail | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const poolRes = await authFetch(`/api/pools/${poolId}`)
      if (poolRes.ok) setPool(await poolRes.json())
    } finally {
      setLoading(false)
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return <p className="text-sm text-muted-foreground">Cargando configuración del pool…</p>
  }

  const hasTarifa = pool?.hourly_rate != null
  const hasAlpha = pool?.cost_equal_share_ratio != null

  if (!hasTarifa && !hasAlpha) {
    return (
      <p className="text-sm text-muted-foreground">
        El administrador aún no publicó tarifa de honorarios.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-foreground">Configuración del pool</p>
      <Separator />
      <dl className="divide-y divide-border/60 text-sm">
        {hasTarifa && (
          <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              <Banknote className="h-3.5 w-3.5" />
              Tarifa horaria
            </dt>
            <dd className="font-medium">{formatMoney(pool!.hourly_rate)}</dd>
          </div>
        )}
        {hasAlpha && (
          <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              <Percent className="h-3.5 w-3.5" />
              Reparto de costos
            </dt>
            <dd>{formatAlpha(pool!.cost_equal_share_ratio)}</dd>
          </div>
        )}
        <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
          <dt className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Plataforma
          </dt>
          <dd className="text-muted-foreground">
            Costo operativo calculado automáticamente por uso en cada liquidación.
          </dd>
        </div>
      </dl>
    </div>
  )
}
