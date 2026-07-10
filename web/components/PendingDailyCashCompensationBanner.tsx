"use client"

import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { hasUploadedProof } from "@/lib/payment-proof"
import { Banknote, Upload } from "lucide-react"

type TransferRow = {
  id: number
  business_id: number
  business_name: string
  direction: "BUSINESS_TO_ADMIN" | "ADMIN_TO_BUSINESS"
  amount: number
  status: string
  has_proof: boolean
  proof_uploaded_at: string | null
  rejection_reason: string | null
  proof_deadline_at: string | null
}

type CycleRow = {
  id: number
  status: string
  transfers: TransferRow[]
}

type PayoutInfo = {
  admin_payout_cbu: string | null
  admin_payout_alias: string | null
}

type Props = {
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  poolId: number | null
  selectedBusinessId: number
  refreshKey?: number
  onAction?: (message: string) => void
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(value)
}

export function PendingDailyCashCompensationBanner({
  authFetch,
  poolId,
  selectedBusinessId,
  refreshKey = 0,
  onAction,
}: Props) {
  const [cycle, setCycle] = useState<CycleRow | null>(null)
  const [payout, setPayout] = useState<PayoutInfo | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (poolId == null || selectedBusinessId <= 0) {
      setCycle(null)
      return
    }
    try {
      const [cycleRes, payoutRes] = await Promise.all([
        authFetch(`/api/pools/${poolId}/cash-compensation/current`),
        authFetch(`/api/pools/${poolId}/payout-info`),
      ])
      if (!cycleRes.ok) {
        setCycle(null)
        return
      }
      const cycleData = (await cycleRes.json()) as CycleRow
      setCycle(cycleData)
      if (payoutRes.ok) {
        setPayout(await payoutRes.json())
      }
    } catch {
      setCycle(null)
    }
  }, [authFetch, poolId, selectedBusinessId])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  const loadEvent = useEffectEvent(load)

  useEffect(() => {
    if (poolId == null) return
    const timer = setInterval(() => void loadEvent(), 30_000)
    return () => clearInterval(timer)
  }, [poolId])

  const myTransfers = useMemo(() => {
    if (!cycle) return []
    return cycle.transfers.filter((t) => t.business_id === selectedBusinessId)
  }, [cycle, selectedBusinessId])

  const actionable = useMemo(
    () =>
      myTransfers.filter(
        (t) =>
          (t.direction === "BUSINESS_TO_ADMIN" &&
            (t.status === "PENDING" || t.status === "REJECTED")) ||
          (t.direction === "ADMIN_TO_BUSINESS" && t.status === "PAID" && hasUploadedProof(t)),
      ),
    [myTransfers],
  )

  const viewProof = async (transferId: number) => {
    try {
      const res = await authFetch(`/api/cash-compensation/transfers/${transferId}/proof`)
      if (!res.ok) throw new Error(await res.text())
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      window.open(url, "_blank", "noopener,noreferrer")
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) {
      onAction?.(e instanceof Error ? e.message : "No se pudo abrir el comprobante")
    }
  }

  const uploadProof = async (transferId: number, file: File) => {
    setBusy(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await authFetch(`/api/cash-compensation/transfers/${transferId}/proof`, {
        method: "POST",
        body: form,
      })
      if (!res.ok) throw new Error(await res.text())
      onAction?.("Evidencia adjuntada")
      await load()
    } catch (e) {
      onAction?.(e instanceof Error ? e.message : "No se pudo subir la evidencia")
    } finally {
      setBusy(false)
    }
  }

  const declarePaid = async (transferId: number) => {
    setBusy(true)
    try {
      const res = await authFetch(`/api/cash-compensation/transfers/${transferId}/submit-payment`, {
        method: "POST",
      })
      if (!res.ok) throw new Error(await res.text())
      onAction?.("Pago declarado — queda en revisión")
      await load()
    } catch (e) {
      onAction?.(e instanceof Error ? e.message : "No se pudo declarar el pago")
    } finally {
      setBusy(false)
    }
  }

  if (actionable.length === 0) return null

  return (
    <div className="mb-3 shrink-0 space-y-2" data-testid="daily-cash-compensation-banner">
      {actionable.map((t) => {
        const adminPayout = payout?.admin_payout_alias || payout?.admin_payout_cbu
        const deadline = t.proof_deadline_at
          ? new Date(t.proof_deadline_at).toLocaleString("es-AR")
          : null

        if (t.direction === "BUSINESS_TO_ADMIN") {
          return (
            <div
              key={t.id}
              className="flex flex-col gap-3 rounded-lg border border-sky-300/50 bg-sky-50/90 px-4 py-3 dark:border-sky-500/30 dark:bg-sky-950/25 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2">
                <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-sky-700 dark:text-sky-300" />
                <div>
                  <p className="text-sm font-semibold text-sky-950 dark:text-sky-50">
                    Compensación diaria: transferí {formatMoney(t.amount)} al administrador
                  </p>
                  {adminPayout ? (
                    <p className="text-xs text-sky-800 dark:text-sky-200">CBU/alias admin: {adminPayout}</p>
                  ) : null}
                  {deadline ? (
                    <p className="text-xs text-muted-foreground">Plazo: {deadline}</p>
                  ) : null}
                  {t.status === "REJECTED" && t.rejection_reason ? (
                    <p className="text-xs text-destructive">Rechazado: {t.rejection_reason}</p>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => void declarePaid(t.id)}
                >
                  Ya pagué
                </Button>
                <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-sky-600 px-3 py-2 text-sm font-medium text-sky-800 hover:bg-sky-100 dark:text-sky-100 dark:hover:bg-sky-900/40">
                  <Upload className="h-4 w-4" />
                  Adjuntar evidencia
                  <input
                    type="file"
                    accept="image/png,image/jpeg,application/pdf"
                    className="hidden"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void uploadProof(t.id, file)
                      e.target.value = ""
                    }}
                  />
                </label>
              </div>
            </div>
          )
        }

        return (
          <div
            key={t.id}
            className="flex flex-col gap-2 rounded-lg border border-emerald-300/50 bg-emerald-50/90 px-4 py-3 dark:border-emerald-500/30 dark:bg-emerald-950/25 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-50">
              Recibiste compensación por {formatMoney(t.amount)}
            </p>
            {hasUploadedProof(t) ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void viewProof(t.id)}
              >
                Ver comprobante
              </Button>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
