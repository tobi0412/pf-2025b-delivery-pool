"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import DailyCompensationCalendar from "@/components/DailyCompensationCalendar"
import { cycleDayKey, cycleDayLabel, isPaymentActionRequired, paymentStatusLabel } from "@/lib/payment-flow"
import { Copy, Upload } from "lucide-react"

type TransferRow = {
  id: number
  business_id: number
  business_name: string
  direction: "BUSINESS_TO_ADMIN" | "ADMIN_TO_BUSINESS"
  amount: number
  status: string
  cash_origin_total: number | null
  cash_destination_total: number | null
  net_balance: number | null
  has_proof: boolean
  rejection_reason: string | null
  proof_deadline_at: string | null
}

type CycleRow = {
  id: number
  pool_id: number
  period_start: string
  period_end: string
  status: string
  reconciliation_ok: boolean | null
  transfers: TransferRow[]
  inbound_approved_count: number
  inbound_total_count: number
  outbound_paid_count: number
  outbound_total_count: number
}

type PayoutInfo = {
  admin_payout_cbu: string | null
  admin_payout_alias: string | null
}

type Props = {
  poolId: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  onMessage?: (message: string) => void
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(value)
}

export default function PoolDailyCashCompensationSection({ poolId, authFetch, onMessage }: Props) {
  const [cycles, setCycles] = useState<CycleRow[]>([])
  const [selectedCycleId, setSelectedCycleId] = useState<number | null>(null)
  const [matrix, setMatrix] = useState<CycleRow | null>(null)
  const [payout, setPayout] = useState<PayoutInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [rejectReason, setRejectReason] = useState("")
  const [rejectTarget, setRejectTarget] = useState<number | null>(null)

  const loadCycles = useCallback(async () => {
    const res = await authFetch(`/api/pools/${poolId}/cash-compensation/cycles`)
    if (!res.ok) return []
    return (await res.json()) as CycleRow[]
  }, [authFetch, poolId])

  const loadMatrix = useCallback(
    async (cycleId: number) => {
      const res = await authFetch(`/api/pools/${poolId}/cash-compensation/cycles/${cycleId}/matrix`)
      if (!res.ok) return null
      return (await res.json()) as CycleRow
    },
    [authFetch, poolId],
  )

  const loadPayout = useCallback(async () => {
    const res = await authFetch(`/api/pools/${poolId}/payout-info`)
    if (!res.ok) return null
    return (await res.json()) as PayoutInfo
  }, [authFetch, poolId])

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const [list, payoutInfo] = await Promise.all([loadCycles(), loadPayout()])
      setCycles(list)
      setPayout(payoutInfo)
      const cycleId = selectedCycleId ?? list[0]?.id ?? null
      if (cycleId != null) {
        setSelectedCycleId(cycleId)
        setMatrix(await loadMatrix(cycleId))
      } else {
        setMatrix(null)
      }
    } finally {
      setLoading(false)
    }
  }, [loadCycles, loadMatrix, loadPayout, selectedCycleId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const progress = useMemo(() => {
    if (!matrix) return null
    return {
      inbound: `${matrix.inbound_approved_count}/${matrix.inbound_total_count}`,
      outbound: `${matrix.outbound_paid_count}/${matrix.outbound_total_count}`,
    }
  }, [matrix])

  const cyclePendingIds = useMemo(() => {
    const ids = new Set<number>()
    for (const cycle of cycles) {
      const needsAction = cycle.transfers.some(
        (t) =>
          t.direction === "BUSINESS_TO_ADMIN" &&
          (t.status === "PENDING" || t.status === "PROOF_SUBMITTED" || t.status === "REJECTED"),
      )
      if (needsAction) ids.add(cycle.id)
    }
    return ids
  }, [cycles])

  const paymentDueDayKeys = useMemo(() => {
    const keys = new Set<string>()
    for (const cycle of cycles) {
      const needsAction = cycle.transfers.some(
        (t) =>
          t.direction === "BUSINESS_TO_ADMIN" &&
          (t.status === "PENDING" || t.status === "PROOF_SUBMITTED" || t.status === "REJECTED"),
      )
      if (needsAction) keys.add(cycleDayKey(cycle.period_start))
    }
    return keys
  }, [cycles])

  const viewProof = async (transferId: number) => {
    try {
      const res = await authFetch(`/api/cash-compensation/transfers/${transferId}/proof`)
      if (!res.ok) throw new Error(await res.text())
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      window.open(url, "_blank", "noopener,noreferrer")
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) {
      onMessage?.(e instanceof Error ? e.message : "No se pudo abrir el comprobante")
    }
  }

  const review = async (transferId: number, approved: boolean, reason?: string) => {
    setBusyId(transferId)
    try {
      const res = await authFetch(`/api/cash-compensation/transfers/${transferId}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved, reason: reason ?? null }),
      })
      if (!res.ok) throw new Error(await res.text())
      onMessage?.(approved ? "Comprobante aprobado" : "Comprobante rechazado")
      await refresh()
    } catch (e) {
      onMessage?.(e instanceof Error ? e.message : "Error al revisar")
    } finally {
      setBusyId(null)
      setRejectTarget(null)
      setRejectReason("")
    }
  }

  const uploadProof = async (transferId: number, file: File) => {
    setBusyId(transferId)
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await authFetch(`/api/cash-compensation/transfers/${transferId}/proof`, {
        method: "POST",
        body: form,
      })
      if (!res.ok) throw new Error(await res.text())
      onMessage?.("Comprobante registrado")
      await refresh()
    } catch (e) {
      onMessage?.(e instanceof Error ? e.message : "Error al subir comprobante")
    } finally {
      setBusyId(null)
    }
  }

  const closeCycle = async () => {
    if (!matrix) return
    setBusyId(-1)
    try {
      const res = await authFetch(
        `/api/pools/${poolId}/cash-compensation/cycles/${matrix.id}/close`,
        { method: "POST" },
      )
      if (!res.ok) throw new Error(await res.text())
      onMessage?.("Ciclo cerrado")
      await refresh()
    } catch (e) {
      onMessage?.(e instanceof Error ? e.message : "No se pudo cerrar el ciclo")
    } finally {
      setBusyId(null)
    }
  }

  const copyAdminPayout = async () => {
    const text = payout?.admin_payout_alias || payout?.admin_payout_cbu
    if (!text) return
    await navigator.clipboard.writeText(text)
    onMessage?.("CBU/alias copiado")
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Cargando compensación diaria…</p>
  }

  if (cycles.length === 0) {
    return (
      <Card className="p-4" data-testid="daily-cash-compensation-empty">
        <p className="text-sm text-muted-foreground">
          No hay ciclos diarios aún. Activá la compensación diaria y esperá el primer corte.
        </p>
      </Card>
    )
  }

  return (
    <Card className="p-4" data-testid="daily-cash-compensation-section">
      <DailyCompensationCalendar
        cycles={cycles}
        selectedCycleId={selectedCycleId}
        paymentDueDayKeys={paymentDueDayKeys}
        onSelectCycle={(id) => {
          setSelectedCycleId(id)
          void loadMatrix(id).then(setMatrix)
        }}
      />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold">Compensación diaria</p>
          <p className="text-xs text-muted-foreground">Matriz de transferencias con comprobantes</p>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="cycle-select" className="text-xs">
            Día
          </Label>
          <select
            id="cycle-select"
            className="rounded-md border px-2 py-1 text-sm"
            value={selectedCycleId ?? ""}
            onChange={(e) => {
              const id = Number(e.target.value)
              setSelectedCycleId(id)
              void loadMatrix(id).then(setMatrix)
            }}
          >
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {cyclePendingIds.has(c.id) ? "● " : ""}
                {cycleDayLabel(c)}
                {cyclePendingIds.has(c.id) ? " · pendiente" : ""}
              </option>
            ))}
          </select>
          <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>
            Actualizar
          </Button>
        </div>
      </div>

      {matrix ? (
        <>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <Badge variant="outline">Estado: {matrix.status}</Badge>
            {progress ? (
              <>
                <Badge variant="secondary">Entradas: {progress.inbound}</Badge>
                <Badge variant="secondary">Salidas: {progress.outbound}</Badge>
              </>
            ) : null}
            {matrix.reconciliation_ok === false ? (
              <Badge variant="destructive">Cuadre pendiente</Badge>
            ) : null}
          </div>

          {(payout?.admin_payout_cbu || payout?.admin_payout_alias) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs">
              <span>
                CBU admin: {payout.admin_payout_alias || payout.admin_payout_cbu}
              </span>
              <Button type="button" size="sm" variant="ghost" onClick={() => void copyAdminPayout()}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}

          <Separator className="my-3" />

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-2">Comercio</th>
                  <th className="py-2 pr-2">Origen / Destino</th>
                  <th className="py-2 pr-2">Monto</th>
                  <th className="py-2 pr-2">Dirección</th>
                  <th className="py-2 pr-2">Estado</th>
                  <th className="py-2">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {matrix.transfers.map((t) => (
                  <tr key={t.id} className="border-b align-top">
                    <td className="py-2 pr-2 font-medium">{t.business_name}</td>
                    <td className="py-2 pr-2 text-xs text-muted-foreground">
                      {t.cash_origin_total != null ? formatMoney(t.cash_origin_total) : "—"} /{" "}
                      {t.cash_destination_total != null ? formatMoney(t.cash_destination_total) : "—"}
                    </td>
                    <td className="py-2 pr-2">{formatMoney(t.amount)}</td>
                    <td className="py-2 pr-2 text-xs">
                      {t.direction === "BUSINESS_TO_ADMIN" ? "→ Admin" : "Admin →"}
                    </td>
                    <td className="py-2 pr-2">
                      <Badge variant="outline">{paymentStatusLabel(t.status)}</Badge>
                      {t.rejection_reason ? (
                        <p className="mt-1 text-xs text-destructive">{t.rejection_reason}</p>
                      ) : null}
                    </td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-1">
                        {t.has_proof ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void viewProof(t.id)}
                          >
                            Ver
                          </Button>
                        ) : null}
                        {t.direction === "BUSINESS_TO_ADMIN" &&
                        (t.status === "PENDING" || t.status === "PROOF_SUBMITTED") ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              disabled={busyId === t.id}
                              onClick={() => void review(t.id, true)}
                            >
                              Confirmar recibido
                            </Button>
                            {t.status === "PROOF_SUBMITTED" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                disabled={busyId === t.id}
                                onClick={() => setRejectTarget(t.id)}
                              >
                                Rechazar
                              </Button>
                            ) : null}
                          </>
                        ) : null}
                        {t.direction === "ADMIN_TO_BUSINESS" && t.status === "PENDING" ? (
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs">
                            <Upload className="h-3.5 w-3.5" />
                            Subir pago
                            <input
                              type="file"
                              accept="image/png,image/jpeg,application/pdf"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0]
                                if (file) void uploadProof(t.id, file)
                                e.target.value = ""
                              }}
                            />
                          </label>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {matrix.status !== "CLOSED" && matrix.status !== "CLOSED_WITH_EXCEPTIONS" ? (
            <div className="mt-4">
              <Button type="button" disabled={busyId === -1} onClick={() => void closeCycle()}>
                Cerrar ciclo del día
              </Button>
            </div>
          ) : null}
        </>
      ) : null}

      {rejectTarget != null ? (
        <div className="mt-4 space-y-2 rounded-md border p-3">
          <Label htmlFor="reject-reason">Motivo de rechazo</Label>
          <Input
            id="reject-reason"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => void review(rejectTarget, false, rejectReason)}
            >
              Confirmar rechazo
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setRejectTarget(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  )
}
