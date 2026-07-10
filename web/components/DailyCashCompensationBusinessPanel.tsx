"use client"

import { useCallback, useEffect, useMemo, useReducer } from "react"
import type { Dispatch } from "react"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import CollapsibleDailyCompensationCalendar from "@/components/CollapsibleDailyCompensationCalendar"
import { ProofPreviewDialog, useProofPreview } from "@/components/ProofPreviewDialog"
import PaymentObligationCard from "@/components/PaymentObligationCard"
import {
  cycleDayKey,
  cycleDayLabel,
  isPaymentActionRequired,
  payerSubtitle,
  paymentStatusLabel,
} from "@/lib/payment-flow"
import {
  getStoredDailyCycleId,
  setStoredDailyCycleId,
} from "@/lib/liquidaciones-preferences"
import { AlertCircle, Banknote, Landmark } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  dailyCashCompensationBusinessDataReducer,
  dailyCashCompensationBusinessUiReducer,
  initialDailyCashCompensationBusinessDataState,
  initialDailyCashCompensationBusinessUiState,
  type DailyCashCompensationBusinessUiAction,
  type DailyCashCompensationBusinessUiState,
  type CycleRow,
  type PayoutInfo,
  type TransferRow,
} from "@/components/daily-cash-compensation-business-panel-state"

type AuthFetch = (path: string, init?: RequestInit) => Promise<Response>

type Props = {
  poolId: number
  myBusinessIds: number[]
  authFetch: AuthFetch
  onMessage?: (message: string) => void
}

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 })

function formatMoney(value: number | null | undefined) {
  if (value == null || Number.isNaN(value)) return "-"
  return money.format(value)
}

function pickCycleId(rows: CycleRow[], poolId: number, preferId?: number | null) {
  const candidates = [
    preferId,
    getStoredDailyCycleId(poolId),
    rows.find((c) => c.status === "AWAITING_INBOUND" || c.status === "AWAITING_OUTBOUND")?.id,
    rows[0]?.id,
  ]
  for (const id of candidates) {
    if (id != null && rows.some((c) => c.id === id)) return id
  }
  return null
}

export default function DailyCashCompensationBusinessPanel({
  poolId,
  myBusinessIds,
  authFetch,
  onMessage,
}: Props) {
  const [data, dispatchData] = useReducer(
    dailyCashCompensationBusinessDataReducer,
    initialDailyCashCompensationBusinessDataState,
  )
  const [ui, dispatchUi] = useReducer(
    dailyCashCompensationBusinessUiReducer,
    initialDailyCashCompensationBusinessUiState,
  )
  const proofPreview = useProofPreview()

  const load = useCallback(
    async (keepCycleId?: number | null, options?: { silent?: boolean }) => {
      if (!options?.silent) dispatchData({ type: "load_start" })
      dispatchData({ type: "set_error", error: null })
      try {
        const [cyclesRes, payoutRes] = await Promise.all([
          authFetch(`/api/pools/${poolId}/cash-compensation/cycles`),
          authFetch(`/api/pools/${poolId}/payout-info`),
        ])
        if (!cyclesRes.ok) {
          const text = await cyclesRes.text()
          dispatchData({
            type: "load_cycles_error",
            error:
              cyclesRes.status === 404
                ? "El backend no expone compensación diaria — reconstruí el contenedor API (docker compose up --build)."
                : text || `Error ${cyclesRes.status} al cargar ciclos`,
          })
          return
        }
        const rows: CycleRow[] = await cyclesRes.json()
        const cycleId = pickCycleId(rows, poolId, keepCycleId)
        const payout: PayoutInfo | null = payoutRes.ok ? await payoutRes.json() : null
        if (cycleId != null) setStoredDailyCycleId(poolId, cycleId)
        dispatchData({
          type: "load_success",
          cycles: rows,
          cycleId,
          cycle: cycleId != null ? rows.find((c) => c.id === cycleId) ?? null : null,
          payout,
        })
      } catch (e) {
        dispatchData({
          type: "set_error",
          error: e instanceof Error ? e.message : "No se pudo cargar la compensación diaria",
        })
      } finally {
        if (!options?.silent) dispatchData({ type: "load_end" })
      }
    },
    [authFetch, poolId],
  )

  const loadCycle = useCallback(
    (cycleId: number) => {
      setStoredDailyCycleId(poolId, cycleId)
      const fromList = data.cycles.find((c) => c.id === cycleId)
      if (fromList) {
        dispatchData({ type: "select_cycle_from_list", cycle: fromList })
        return
      }
      dispatchData({ type: "select_cycle_start", cycleId })
      void authFetch(`/api/pools/${poolId}/cash-compensation/cycles/${cycleId}`)
        .then(async (cycleRes) => {
          if (!cycleRes.ok) throw new Error(await cycleRes.text())
          dispatchData({ type: "select_cycle_success", cycle: await cycleRes.json() })
        })
        .catch((e) => {
          dispatchData({
            type: "set_error",
            error: e instanceof Error ? e.message : "No se pudo cargar el día seleccionado",
          })
        })
        .finally(() => dispatchData({ type: "select_cycle_end" }))
    },
    [authFetch, data.cycles, poolId],
  )

  useEffect(() => {
    void load()
  }, [load])

  const myTransfers = useMemo(() => {
    if (!data.cycle) return []
    const myBusinessIdSet = new Set(myBusinessIds)
    return data.cycle.transfers.filter((t) => myBusinessIdSet.has(t.business_id))
  }, [data.cycle, myBusinessIds])

  const paymentDueDayKeys = useMemo(() => {
    const keys = new Set<string>()
    const myBusinessIdSet = new Set(myBusinessIds)
    for (const c of data.cycles) {
      const mustPay = c.transfers.some(
        (t) =>
          myBusinessIdSet.has(t.business_id) &&
          t.direction === "BUSINESS_TO_ADMIN" &&
          isPaymentActionRequired(t.status) &&
          t.amount > 0,
      )
      if (mustPay) keys.add(cycleDayKey(c.period_start))
    }
    return keys
  }, [data.cycles, myBusinessIds])

  const declarePaid = async (transfer: TransferRow) => {
    dispatchData({ type: "set_busy_transfer_id", busyTransferId: transfer.id })
    try {
      const res = await authFetch(`/api/cash-compensation/transfers/${transfer.id}/submit-payment`, {
        method: "POST",
      })
      if (!res.ok) throw new Error(await res.text())
      onMessage?.("Pago declarado — queda en revisión")
      await load(data.selectedCycleId, { silent: true })
    } catch (e) {
      dispatchData({
        type: "set_error",
        error: e instanceof Error ? e.message : "No se pudo declarar el pago",
      })
    } finally {
      dispatchData({ type: "set_busy_transfer_id", busyTransferId: null })
    }
  }

  const uploadProof = async (transfer: TransferRow, file: File) => {
    dispatchData({ type: "set_busy_transfer_id", busyTransferId: transfer.id })
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await authFetch(`/api/cash-compensation/transfers/${transfer.id}/proof`, {
        method: "POST",
        body: form,
      })
      if (!res.ok) throw new Error(await res.text())
      onMessage?.("Evidencia adjuntada")
      await load(data.selectedCycleId, { silent: true })
    } catch (e) {
      dispatchData({
        type: "set_error",
        error: e instanceof Error ? e.message : "No se pudo subir la evidencia",
      })
    } finally {
      dispatchData({ type: "set_busy_transfer_id", busyTransferId: null })
    }
  }

  const copy = async (label: string, value: string | null | undefined) => {
    if (!value) return
    await navigator.clipboard.writeText(value)
    onMessage?.(`${label} copiado`)
  }

  const viewProof = async (transfer: TransferRow) => {
    try {
      await proofPreview.openProof(
        () => authFetch(`/api/cash-compensation/transfers/${transfer.id}/proof`),
        "Comprobante de pago",
        transfer.business_name,
      )
    } catch (e) {
      dispatchData({
        type: "set_error",
        error: e instanceof Error ? e.message : "No se pudo abrir el comprobante",
      })
    }
  }

  if (data.loading && data.cycles.length === 0) {
    return <p className="text-sm text-muted-foreground">Cargando compensación diaria…</p>
  }

  return (
    <div className="space-y-4" data-testid="daily-cash-compensation-business">
      {data.cycles.length > 0 ? (
        <CollapsibleDailyCompensationCalendar
          cycles={data.cycles}
          selectedCycleId={data.selectedCycleId}
          paymentDueDayKeys={paymentDueDayKeys}
          onSelectCycle={loadCycle}
          subtitle="Los días resaltados tienen un pago pendiente tuyo."
        />
      ) : (
        <Card className="border-dashed p-6 text-center text-sm text-muted-foreground">
          Todavía no hay días con compensación diaria.
        </Card>
      )}

      {data.error ? (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {data.error}
        </div>
      ) : null}

      {!data.cycle && data.cycles.length === 0 && !data.loading ? (
        <Card className="border-dashed p-8 text-center" data-testid="daily-cash-compensation-empty">
          <Banknote className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 font-semibold">Sin ciclo diario activo</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuando el pool cierre el corte del día, acá vas a ver si tenés que transferir o si te corresponde cobrar.
          </p>
        </Card>
      ) : null}

      {data.cycle ? (
        <div className="rounded-lg border bg-muted/25 px-4 py-3 text-sm">
          <p className="font-medium">{cycleDayLabel(data.cycle.period_start, data.cycle.status)}</p>
          <p className="mt-1 text-muted-foreground">Efectivo del día entre comercios</p>
        </div>
      ) : null}

      {(data.payout?.admin_payout_cbu || data.payout?.admin_payout_alias) && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border px-4 py-3 text-sm">
          <Landmark className="h-4 w-4 text-muted-foreground" />
          <span>CBU admin: {data.payout.admin_payout_alias ?? data.payout.admin_payout_cbu}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => void copy("CBU", data.payout?.admin_payout_alias ?? data.payout?.admin_payout_cbu)}
          >
            Copiar
          </Button>
        </div>
      )}

      {data.cycleLoading ? (
        <p className="text-sm text-muted-foreground">Actualizando día…</p>
      ) : null}

      {!data.loading && data.cycle && myTransfers.length === 0 ? (
        <Card className="border-dashed p-8 text-center text-sm text-muted-foreground">
          No hay movimientos de efectivo para tus comercios en este día.
        </Card>
      ) : null}

      {data.cycle
        ? myTransfers.map((transfer) => {
            const mustPay = transfer.direction === "BUSINESS_TO_ADMIN"
            const canDeclare = mustPay && isPaymentActionRequired(transfer.status)
            const canUpload =
              mustPay &&
              (isPaymentActionRequired(transfer.status) || transfer.status === "PROOF_SUBMITTED")
            return (
              <PaymentObligationCard
                key={transfer.id}
                title={transfer.business_name}
                subtitle={
                  mustPay ? payerSubtitle(transfer.status) : "El administrador te transfiere efectivo del día"
                }
                amount={transfer.amount}
                status={transfer.status}
                rejectionReason={transfer.rejection_reason}
                busy={data.busyTransferId === transfer.id}
                canDeclarePaid={canDeclare}
                canUploadProof={canUpload}
                proof={transfer}
                onDeclarePaid={() => void declarePaid(transfer)}
                onUploadProof={(file) => void uploadProof(transfer, file)}
                onViewProof={() => void viewProof(transfer)}
                onCopyAmount={() => void copy("Importe", String(Math.round(transfer.amount)))}
                onCopyCbu={
                  mustPay
                    ? () => void copy("CBU", data.payout?.admin_payout_alias ?? data.payout?.admin_payout_cbu ?? "")
                    : undefined
                }
                copyCbuDisabled={!data.payout?.admin_payout_cbu && !data.payout?.admin_payout_alias}
                onViewDetail={() => dispatchUi({ type: "set_detail_transfer", transfer })}
              />
            )
          })
        : null}

      <DailyBusinessPanelDialogs ui={ui} dispatchUi={dispatchUi} proofPreview={proofPreview} />
    </div>
  )
}

function DailyBusinessPanelDialogs({
  ui,
  dispatchUi,
  proofPreview,
}: {
  ui: DailyCashCompensationBusinessUiState
  dispatchUi: Dispatch<DailyCashCompensationBusinessUiAction>
  proofPreview: ReturnType<typeof useProofPreview>
}) {
  return (
    <>
      <Dialog
        open={Boolean(ui.detailTransfer)}
        onOpenChange={(open) => !open && dispatchUi({ type: "set_detail_transfer", transfer: null })}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Detalle de compensacion</DialogTitle>
            <DialogDescription>Efectivo del dia - como se calculo el monto.</DialogDescription>
          </DialogHeader>
          {ui.detailTransfer ? <DailyTransferAudit transfer={ui.detailTransfer} /> : null}
        </DialogContent>
      </Dialog>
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

function DailyTransferAudit({ transfer }: { transfer: TransferRow }) {
  const origin = transfer.cash_origin_total ?? 0
  const destination = transfer.cash_destination_total ?? 0
  const cashPosition = destination - origin

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-muted/25 p-4">
        <p className="font-semibold">{transfer.business_name}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {transfer.direction === "BUSINESS_TO_ADMIN"
            ? "Transferis al administrador"
            : "El administrador te transfiere"}{" "}
          · {paymentStatusLabel(transfer.status)}
        </p>
      </div>
      <div className="overflow-hidden rounded-lg border">
        <div className="border-b bg-muted/20 px-4 py-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Calculo del dia</p>
        </div>
        <div className="divide-y text-sm">
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-muted-foreground">Cobrado por mis pedidos</span>
            <span className="font-medium tabular-nums">{formatMoney(origin)}</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-muted-foreground">Recibido en mi local</span>
            <span className="font-medium tabular-nums">−{formatMoney(destination)}</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-muted-foreground">Balance de efectivo</span>
            <span className="font-medium tabular-nums">{formatMoney(cashPosition)}</span>
          </div>
          <div className="flex items-center justify-between bg-muted/15 px-4 py-3">
            <span className="font-semibold">Monto a mover hoy</span>
            <span className="text-lg font-black tabular-nums">{formatMoney(transfer.amount)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
