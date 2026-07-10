"use client"

import { useCallback, useEffect, useMemo, useReducer, useRef } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import CollapsibleDailyCompensationCalendar from "@/components/CollapsibleDailyCompensationCalendar"
import { ProofPreviewDialog, useProofPreview } from "@/components/ProofPreviewDialog"
import { hasUploadedProof } from "@/lib/payment-proof"
import { cycleDayKey, cycleDayLabel, isPaymentActionRequired, isPaymentAwaitingReview, paymentStatusLabel } from "@/lib/payment-flow"
import {
  getStoredDailyCycleId,
  setStoredDailyCycleId,
} from "@/lib/liquidaciones-preferences"
import { Copy, Upload } from "lucide-react"
import {
  initialPoolDailyCashCompensationDataState,
  initialPoolDailyCashCompensationUiState,
  poolDailyCashCompensationDataReducer,
  poolDailyCashCompensationUiReducer,
  type PoolDailyCycleRow,
  type PoolDailyPayoutInfo,
  type PoolDailyTransferRow,
} from "@/components/pool-daily-cash-compensation-section-state"

type TransferRow = PoolDailyTransferRow
type CycleRow = PoolDailyCycleRow
type PayoutInfo = PoolDailyPayoutInfo

type Props = {
  poolId: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  onMessage?: (message: string) => void
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(value)
}

export default function PoolDailyCashCompensationSection({ poolId, authFetch, onMessage }: Props) {
  const [data, dispatchData] = useReducer(
    poolDailyCashCompensationDataReducer,
    initialPoolDailyCashCompensationDataState,
  )
  const [ui, dispatchUi] = useReducer(poolDailyCashCompensationUiReducer, initialPoolDailyCashCompensationUiState)
  const proofPreview = useProofPreview()
  const selectedCycleRef = useRef<number | null>(null)

  const loadCycles = useCallback(async () => {
    const res = await authFetch(`/api/pools/${poolId}/cash-compensation/cycles`)
    if (!res.ok) {
      const text = await res.text()
      throw new Error(
        res.status === 404
          ? "El backend no expone compensación diaria — reconstruí el contenedor API (docker compose up --build)."
          : text || `Error ${res.status} al cargar ciclos`,
      )
    }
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

  const pickCycleId = useCallback((list: CycleRow[]) => {
    const stored = getStoredDailyCycleId(poolId)
    const candidates = [
      selectedCycleRef.current,
      stored,
      list.find((c) => c.status === "AWAITING_INBOUND" || c.status === "AWAITING_OUTBOUND")?.id,
      list[0]?.id,
    ]
    for (const id of candidates) {
      if (id != null && list.some((c) => c.id === id)) return id
    }
    return null
  }, [poolId])

  const loadMatrixForCycle = useCallback(
    async (cycleId: number) => {
      selectedCycleRef.current = cycleId
      setStoredDailyCycleId(poolId, cycleId)
      dispatchData({ type: "matrix_load_start", cycleId })
      try {
        dispatchData({ type: "matrix_load_success", matrix: await loadMatrix(cycleId) })
      } finally {
        dispatchData({ type: "matrix_load_end" })
      }
    },
    [loadMatrix, poolId],
  )

  const refresh = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) dispatchData({ type: "load_start" })
      try {
        const [list, payoutInfo] = await Promise.all([loadCycles(), loadPayout()])
        const cycleId = pickCycleId(list)
        if (cycleId != null) {
          selectedCycleRef.current = cycleId
          setStoredDailyCycleId(poolId, cycleId)
          dispatchData({ type: "matrix_load_start", cycleId })
          const matrix = await loadMatrix(cycleId)
          dispatchData({
            type: "load_success",
            cycles: list,
            payout: payoutInfo,
            selectedCycleId: cycleId,
            matrix,
          })
          dispatchData({ type: "matrix_load_end" })
        } else {
          selectedCycleRef.current = null
          dispatchData({
            type: "load_success",
            cycles: list,
            payout: payoutInfo,
            selectedCycleId: null,
            matrix: null,
          })
        }
      } catch (e) {
        selectedCycleRef.current = null
        dispatchData({
          type: "load_error",
          error: e instanceof Error ? e.message : "No se pudieron cargar los ciclos diarios",
        })
      } finally {
        if (!options?.silent) dispatchData({ type: "load_end" })
      }
    },
    [loadCycles, loadMatrix, loadPayout, pickCycleId, poolId],
  )

  const runCatchUp = async () => {
    dispatchData({ type: "set_catch_up_busy", busy: true })
    try {
      const res = await authFetch(`/api/pools/${poolId}/cash-compensation/catch-up`, { method: "POST" })
      if (!res.ok) throw new Error(await res.text())
      const body = (await res.json()) as { created_count?: number }
      onMessage?.(
        body.created_count && body.created_count > 0
          ? `Se generaron ${body.created_count} ciclo(s) diario(s)`
          : "No había días pendientes por generar",
      )
      await refresh({ silent: true })
    } catch (e) {
      dispatchData({
        type: "load_error",
        error: e instanceof Error ? e.message : "No se pudo generar ciclos pendientes",
      })
    } finally {
      dispatchData({ type: "set_catch_up_busy", busy: false })
    }
  }

  useEffect(() => {
    void refresh()
  }, [refresh])

  const progress = useMemo(() => {
    if (!data.matrix) return null
    return {
      inbound: `${data.matrix.inbound_approved_count}/${data.matrix.inbound_total_count}`,
      outbound: `${data.matrix.outbound_paid_count}/${data.matrix.outbound_total_count}`,
    }
  }, [data.matrix])

  const cyclePendingIds = useMemo(() => {
    const ids = new Set<number>()
    for (const cycle of data.cycles) {
      const needsAction = cycle.transfers.some(
        (t) =>
          t.direction === "BUSINESS_TO_ADMIN" &&
          (isPaymentActionRequired(t.status) || isPaymentAwaitingReview(t.status)),
      )
      if (needsAction) ids.add(cycle.id)
    }
    return ids
  }, [data.cycles])

  const paymentDueDayKeys = useMemo(() => {
    const keys = new Set<string>()
    for (const cycle of data.cycles) {
      const needsAction = cycle.transfers.some(
        (t) =>
          t.direction === "BUSINESS_TO_ADMIN" &&
          isPaymentActionRequired(t.status),
      )
      if (needsAction) keys.add(cycleDayKey(cycle.period_start))
    }
    return keys
  }, [data.cycles])

  const review = async (transferId: number, approved: boolean, reason?: string) => {
    dispatchData({ type: "set_busy_id", busyId: transferId })
    try {
      const res = await authFetch(`/api/cash-compensation/transfers/${transferId}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved, reason: reason ?? null }),
      })
      if (!res.ok) throw new Error(await res.text())
      onMessage?.(approved ? "Comprobante aprobado" : "Comprobante rechazado")
      await refresh({ silent: true })
    } catch (e) {
      onMessage?.(e instanceof Error ? e.message : "Error al revisar")
    } finally {
      dispatchData({ type: "set_busy_id", busyId: null })
      dispatchUi({ type: "clear_reject" })
    }
  }

  const uploadProof = async (transferId: number, file: File) => {
    dispatchData({ type: "set_busy_id", busyId: transferId })
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await authFetch(`/api/cash-compensation/transfers/${transferId}/proof`, {
        method: "POST",
        body: form,
      })
      if (!res.ok) throw new Error(await res.text())
      onMessage?.("Comprobante registrado")
      await refresh({ silent: true })
    } catch (e) {
      onMessage?.(e instanceof Error ? e.message : "Error al subir comprobante")
    } finally {
      dispatchData({ type: "set_busy_id", busyId: null })
    }
  }

  const closeCycle = async () => {
    if (!data.matrix) return
    dispatchData({ type: "set_busy_id", busyId: -1 })
    try {
      const res = await authFetch(
        `/api/pools/${poolId}/cash-compensation/cycles/${data.matrix.id}/close`,
        { method: "POST" },
      )
      if (!res.ok) throw new Error(await res.text())
      onMessage?.("Ciclo cerrado")
      await refresh({ silent: true })
    } catch (e) {
      onMessage?.(e instanceof Error ? e.message : "No se pudo cerrar el ciclo")
    } finally {
      dispatchData({ type: "set_busy_id", busyId: null })
    }
  }

  const viewProof = async (transfer: TransferRow) => {
    try {
      await proofPreview.openProof(
        () => authFetch(`/api/cash-compensation/transfers/${transfer.id}/proof`),
        "Comprobante de pago",
        transfer.business_name,
      )
    } catch (e) {
      onMessage?.(e instanceof Error ? e.message : "No se pudo abrir el comprobante")
    }
  }

  const copyAdminPayout = async () => {
    const text = data.payout?.admin_payout_alias || data.payout?.admin_payout_cbu
    if (!text) return
    await navigator.clipboard.writeText(text)
    onMessage?.("CBU/alias copiado")
  }

  if (data.loading && data.cycles.length === 0) {
    return <p className="text-sm text-muted-foreground">Cargando compensación diaria…</p>
  }

  if (data.cycles.length === 0) {
    return (
      <Card className="p-4" data-testid="daily-cash-compensation-empty">
        {data.loadError ? (
          <p className="text-sm text-destructive">{data.loadError}</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Todavía no hay ciclos diarios registrados. Si ya pasó la hora de corte, podés generarlos ahora.
          </p>
        )}
        {!data.loadError ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={data.catchUpBusy} onClick={() => void runCatchUp()}>
              {data.catchUpBusy ? "Generando…" : "Generar ciclos pendientes"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>
              Reintentar
            </Button>
          </div>
        ) : (
          <Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => void refresh()}>
            Reintentar
          </Button>
        )}
      </Card>
    )
  }

  return (
    <>
    <Card className="p-4" data-testid="daily-cash-compensation-section">
      <CollapsibleDailyCompensationCalendar
        cycles={data.cycles}
        selectedCycleId={data.selectedCycleId}
        paymentDueDayKeys={paymentDueDayKeys}
        onSelectCycle={(id) => void loadMatrixForCycle(id)}
        subtitle="Los días resaltados tienen pagos pendientes de comercios."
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
            value={data.selectedCycleId ?? ""}
            onChange={(e) => {
              const id = Number(e.target.value)
              void loadMatrixForCycle(id)
            }}
          >
            {data.cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {cyclePendingIds.has(c.id) ? "● " : ""}
                {cycleDayLabel(c.period_start, c.status)}
                {cyclePendingIds.has(c.id) ? " · pendiente" : ""}
              </option>
            ))}
          </select>
          <Button type="button" size="sm" variant="outline" onClick={() => void refresh({ silent: true })}>
            Actualizar
          </Button>
        </div>
      </div>

      {data.matrixLoading ? (
        <p className="mt-3 text-sm text-muted-foreground">Cargando matriz del día…</p>
      ) : null}

      {data.matrix ? (
        <>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <Badge variant="outline">Estado: {data.matrix.status}</Badge>
            {progress ? (
              <>
                <Badge variant="neutral">Entradas: {progress.inbound}</Badge>
                <Badge variant="neutral">Salidas: {progress.outbound}</Badge>
              </>
            ) : null}
            {data.matrix.reconciliation_ok === false ? (
              <Badge variant="outline">Cuadre pendiente</Badge>
            ) : null}
          </div>

          {(data.payout?.admin_payout_cbu || data.payout?.admin_payout_alias) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs">
              <span>
                CBU admin: {data.payout.admin_payout_alias || data.payout.admin_payout_cbu}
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
                  <th className="py-2 pr-2">Efectivo del día</th>
                  <th className="py-2 pr-2">A transferir</th>
                  <th className="py-2 pr-2">Quién paga</th>
                  <th className="py-2 pr-2">Estado</th>
                  <th className="py-2">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {data.matrix.transfers.map((t) => (
                  <tr key={t.id} className="border-b align-top">
                    <td className="py-2 pr-2 font-medium">{t.business_name}</td>
                    <td className="py-2 pr-2 text-xs text-muted-foreground">
                      <div>
                        Cobrado en sus pedidos:{" "}
                        {t.cash_origin_total != null ? formatMoney(t.cash_origin_total) : "—"}
                      </div>
                      <div>
                        Recibido en su local:{" "}
                        {t.cash_destination_total != null ? formatMoney(t.cash_destination_total) : "—"}
                      </div>
                    </td>
                    <td className="py-2 pr-2">{formatMoney(t.amount)}</td>
                    <td className="py-2 pr-2 text-xs">
                      {t.direction === "BUSINESS_TO_ADMIN"
                        ? "El comercio le paga al admin"
                        : "El admin le paga al comercio"}
                    </td>
                    <td className="py-2 pr-2">
                      <Badge variant="outline">{paymentStatusLabel(t.status)}</Badge>
                      {t.rejection_reason ? (
                        <p className="mt-1 text-xs text-destructive">{t.rejection_reason}</p>
                      ) : null}
                    </td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-1">
                        {hasUploadedProof(t) ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void viewProof(t)}
                          >
                            Ver comprobante
                          </Button>
                        ) : null}
                        {t.direction === "BUSINESS_TO_ADMIN" &&
                        (t.status === "PENDING" || t.status === "PROOF_SUBMITTED") ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              disabled={data.busyId === t.id}
                              onClick={() => void review(t.id, true)}
                            >
                              Confirmar recibido
                            </Button>
                            {t.status === "PROOF_SUBMITTED" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={data.busyId === t.id}
                                onClick={() => dispatchUi({ type: "set_reject_target", target: t.id })}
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

          {data.matrix.status !== "CLOSED" && data.matrix.status !== "CLOSED_WITH_EXCEPTIONS" ? (
            <div className="mt-4">
              <Button type="button" disabled={data.busyId === -1} onClick={() => void closeCycle()}>
                Cerrar ciclo del día
              </Button>
            </div>
          ) : null}
        </>
      ) : null}

      {ui.rejectTarget != null ? (
        <div className="mt-4 space-y-2 rounded-md border p-3">
          <Label htmlFor="reject-reason">Motivo de rechazo</Label>
          <Input
            id="reject-reason"
            value={ui.rejectReason}
            onChange={(e) => dispatchUi({ type: "set_reject_reason", reason: e.target.value })}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => void review(ui.rejectTarget!, false, ui.rejectReason)}
            >
              Confirmar rechazo
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => dispatchUi({ type: "set_reject_target", target: null })}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
    <ProofPreviewDialog
      open={proofPreview.open}
      preview={proofPreview.preview}
      loading={proofPreview.loading}
      error={proofPreview.error}
      onOpenChange={proofPreview.onOpenChange}
    />
    </>
  )
}
