"use client"

import Link from "next/link"
import { useCallback, useEffect, useEffectEvent, useState } from "react"
import { Banknote, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { CashSettlementRow } from "@/components/CashSettlementsPendingSection"

type Props = {
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  selectedBusinessId: number
  refreshKey?: number
  onAction?: (message: string) => void
}

export function PendingCashSettlementsBanner({
  authFetch,
  selectedBusinessId,
  refreshKey = 0,
  onAction,
}: Props) {
  const [items, setItems] = useState<CashSettlementRow[]>([])
  const [busyId, setBusyId] = useState<number | null>(null)

  const load = useCallback(async () => {
    if (selectedBusinessId <= 0) {
      setItems([])
      return
    }
    try {
      const res = await authFetch("/api/payments/cash-settlements/pending")
      if (!res.ok) return
      const data = (await res.json()) as CashSettlementRow[]
      setItems(
        data.filter(
          (item) => item.business_id == null || item.business_id === selectedBusinessId,
        ),
      )
    } catch {
      setItems([])
    }
  }, [authFetch, selectedBusinessId])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  const loadEvent = useEffectEvent(load)

  useEffect(() => {
    if (selectedBusinessId <= 0) return
    const timer = setInterval(() => void loadEvent(), 15_000)
    return () => clearInterval(timer)
  }, [selectedBusinessId])

  const confirmOne = async (id: number) => {
    setBusyId(id)
    try {
      const res = await authFetch(`/api/payments/cash-settlements/${id}/confirm`, {
        method: "POST",
      })
      if (!res.ok) {
        const body = await res.text()
        throw new Error(body || `Error ${res.status}`)
      }
      onAction?.("Rendición confirmada")
      await load()
    } catch (e) {
      onAction?.(e instanceof Error ? e.message : "No se pudo confirmar")
    } finally {
      setBusyId(null)
    }
  }

  if (items.length === 0) return null

  return (
    <div className="mb-3 shrink-0 space-y-2">
      {items.map((item) => (
        <div
          key={item.id}
          className="flex flex-col gap-3 rounded-lg border border-emerald-300/50 bg-emerald-50/90 px-4 py-3 dark:border-emerald-500/30 dark:bg-emerald-950/25 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-3">
            <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <div className="min-w-0">
              <p className="font-semibold text-emerald-950 dark:text-emerald-50">
                Rendición de efectivo pendiente
              </p>
              <p className="text-sm text-emerald-900/90 dark:text-emerald-100/90">
                {item.rider_name ?? `Repartidor #${item.rider_id}`} quiere rendir{" "}
                <span className="font-medium">
                  ${Number(item.amount).toLocaleString("es-AR")}
                </span>
                {item.business_name ? ` en ${item.business_name}` : ""}.
              </p>
              <p className="text-xs text-emerald-800/75 dark:text-emerald-200/70">
                Confirmá solo si recibiste el efectivo en tu local.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busyId === item.id}
              onClick={() => void confirmOne(item.id)}
            >
              {busyId === item.id ? "Confirmando…" : "Confirmar"}
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href="/pools?tab=rendiciones" className="gap-1">
                Ver en Pools
                <ChevronRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
