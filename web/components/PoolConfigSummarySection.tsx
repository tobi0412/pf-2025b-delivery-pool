"use client"

import { useCallback, useEffect, useState } from "react"
import { Separator } from "@/components/ui/separator"
import { Banknote, Percent, Wallet } from "lucide-react"

type PoolDetail = {
  hourly_rate: number | null
  cost_equal_share_ratio: number | null
}

type PayoutInfo = {
  admin_payout_cbu: string | null
  admin_payout_alias: string | null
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
  const [payout, setPayout] = useState<PayoutInfo | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [poolRes, payoutRes] = await Promise.all([
        authFetch(`/api/pools/${poolId}`),
        authFetch(`/api/pools/${poolId}/payout-info`),
      ])
      if (poolRes.ok) setPool(await poolRes.json())
      if (payoutRes.ok) setPayout(await payoutRes.json())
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

  const hasCbu = payout?.admin_payout_cbu
  const hasTarifa = pool?.hourly_rate != null
  const hasAlpha = pool?.cost_equal_share_ratio != null

  if (!hasCbu && !hasTarifa && !hasAlpha) {
    return (
      <p className="text-sm text-muted-foreground">
        El administrador aún no publicó CBU ni tarifa de honorarios.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-foreground">Configuración del pool</p>
      <Separator />
      <dl className="grid gap-3 sm:grid-cols-2 text-sm">
        {hasCbu && (
          <div className="rounded-lg bg-muted/50 px-3 py-2 sm:col-span-2">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              <Wallet className="h-3.5 w-3.5" />
              CBU del administrador
            </dt>
            <dd className="mt-1 font-mono text-xs break-all">{payout!.admin_payout_cbu}</dd>
            {payout?.admin_payout_alias && (
              <dd className="text-muted-foreground text-xs mt-0.5">Alias: {payout.admin_payout_alias}</dd>
            )}
          </div>
        )}
        {hasTarifa && (
          <div className="rounded-lg bg-muted/50 px-3 py-2">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              <Banknote className="h-3.5 w-3.5" />
              Tarifa horaria
            </dt>
            <dd className="mt-1 font-medium">{formatMoney(pool!.hourly_rate)}</dd>
          </div>
        )}
        {hasAlpha && (
          <div className="rounded-lg bg-muted/50 px-3 py-2">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              <Percent className="h-3.5 w-3.5" />
              Reparto de costos
            </dt>
            <dd className="mt-1">{formatAlpha(pool!.cost_equal_share_ratio)}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}
