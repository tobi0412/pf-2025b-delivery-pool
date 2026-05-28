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
      <dl className="divide-y divide-border/60 text-sm">
        {hasCbu && (
          <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              <Wallet className="h-3.5 w-3.5" />
              CBU del administrador
            </dt>
            <dd>
              <span className="font-mono text-xs break-all">{payout!.admin_payout_cbu}</span>
              {payout?.admin_payout_alias ? (
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Alias: {payout.admin_payout_alias}
                </span>
              ) : null}
            </dd>
          </div>
        )}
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
      </dl>
    </div>
  )
}
