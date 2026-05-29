"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import DailyCompensationCalendar from "@/components/DailyCompensationCalendar"
import PaymentObligationCard from "@/components/PaymentObligationCard"
import {
  cycleDayKey,
  cycleDayLabel,
  isPaymentActionRequired,
  paymentStatusLabel,
} from "@/lib/payment-flow"
import { AlertCircle, Banknote, Landmark } from "lucide-react"
import { Button } from "@/components/ui/button"

type AuthFetch = (path: string, init?: RequestInit) => Promise<Response>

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
  period_start: string
  period_end: string
  status: string
  transfers: TransferRow[]
}

type PayoutInfo = {
  admin_payout_cbu: string | null
  admin_payout_alias: string | null
}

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

export default function DailyCashCompensationBusinessPanel({
  poolId,
  myBusinessIds,
  authFetch,
  onMessage,
}: Props) {
  const [cycle, setCycle] = useState<CycleRow | null>(null)
  const [cycles, setCycles] = useState<CycleRow[]>([])
  const [selectedCycleId, setSelectedCycleId] = useState<number | null>(null)
  const [payout, setPayout] = useState<PayoutInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyTransferId, setBusyTransferId] = useState<number | null>(null)
  const [detailTransfer, setDetailTransfer] = useState<TransferRow | null>(null)

  const load = useCallback(
    async (keepCycleId?: number | null) => {
      setLoading(true)
      setError(null)
      try {
        const [cyclesRes, payoutRes] = await Promise.all([
          authFetch(`/api/pools/${poolId}/cash-compensation/cycles`),
          authFetch(`/api/pools/${poolId}/payout-info`),
        ])
        if (!cyclesRes.ok) {
          setCycle(null)
          setCycles([])
          if (cyclesRes.status !== 404) setError(await cyclesRes.text())
          return
        }
        const rows: CycleRow[] = await cyclesRes.json()
        setCycles(rows)
        const defaultCycleId =
          rows.find((c) => c.status === "AWAITING_INBOUND" || c.status === "AWAITING_OUTBOUND")?.id ??
          rows[0]?.id ??
          null
        const cycleId =
          keepCycleId != null && rows.some((c) => c.id === keepCycleId) ? keepCycleId : defaultCycleId
        setSelectedCycleId(cycleId)
        if (cycleId == null) {
          setCycle(null)
          return
        }
        const cycleRes = await authFetch(`/api/pools/${poolId}/cash-compensation/cycles/${cycleId}`)
        if (!cycleRes.ok) {
          setCycle(null)
          setError(await cycleRes.text())
          return
        }
        setCycle(await cycleRes.json())
        if (payoutRes.ok) setPayout(await payoutRes.json())
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo cargar la compensación diaria")
      } finally {
        setLoading(false)
      }
    },
    [authFetch, poolId],
  )

  const loadCycle = useCallback(
    async (cycleId: number) => {
      setLoading(true)
      setError(null)
      try {
        const cycleRes = await authFetch(`/api/pools/${poolId}/cash-compensation/cycles/${cycleId}`)
        if (!cycleRes.ok) throw new Error(await cycleRes.text())
        setCycle(await cycleRes.json())
        setSelectedCycleId(cycleId)
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo cargar el día seleccionado")
      } finally {
        setLoading(false)
      }
    },
    [authFetch, poolId],
  )

  useEffect(() => {
    void load()
  }, [load])

  const myTransfers = useMemo(() => {
    if (!cycle) return []
    return cycle.transfers.filter((t) => myBusinessIds.includes(t.business_id))
  }, [cycle, myBusinessIds])

  const paymentDueDayKeys = useMemo(() => {
    const keys = new Set<string>()
    for (const c of cycles) {
      const mustPay = c.transfers.some(
        (t) =>
          myBusinessIds.includes(t.business_id) &&
          t.direction === "BUSINESS_TO_ADMIN" &&
          isPaymentActionRequired(t.status) &&
          t.amount > 0,
      )
      if (mustPay) keys.add(cycleDayKey(c.period_start))
    }
    return keys
  }, [cycles, myBusinessIds])

  const declarePaid = async (transfer: TransferRow) => {
    setBusyTransferId(transfer.id)
    try {
      const res = await authFetch(`/api/cash-compensation/transfers/${transfer.id}/submit-payment`, {
        method: "POST",
      })
      if (!res.ok) throw new Error(await res.text())
      onMessage?.("Pago declarado — queda en revisión")
      await load(selectedCycleId)
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo declarar el pago")
    } finally {
      setBusyTransferId(null)
    }
  }

  const uploadProof = async (transfer: TransferRow, file: File) => {
    setBusyTransferId(transfer.id)
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await authFetch(`/api/cash-compensation/transfers/${transfer.id}/proof`, {
        method: "POST",
        body: form,
      })
      if (!res.ok) throw new Error(await res.text())
      onMessage?.("Evidencia adjuntada")
      await load(selectedCycleId)
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir la evidencia")
    } finally {
      setBusyTransferId(null)
    }
  }

  const copy = async (label: string, value: string | null | undefined) => {
    if (!value) return
    await navigator.clipboard.writeText(value)
    onMessage?.(`${label} copiado`)
  }

  const viewProof = async (transferId: number) => {
    try {
      const res = await authFetch(`/api/cash-compensation/transfers/${transferId}/proof`)
      if (!res.ok) throw new Error(await res.text())
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      window.open(url, "_blank", "noopener,noreferrer")
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo abrir el comprobante")
    }
  }

  if (loading && cycles.length === 0) {
    return <p className="text-sm text-muted-foreground">Cargando compensación diaria…</p>
  }

  if (error) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        {error}
      </div>
    )
  }

  if (!cycle && cycles.length === 0) {
    return (
      <Card className="border-dashed p-8 text-center" data-testid="daily-cash-compensation-empty">
        <Banknote className="mx-auto h-8 w-8 text-muted-foreground" />
        <p className="mt-3 font-semibold">Sin ciclo diario activo</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Cuando el pool cierre el corte del día, acá vas a ver si tenés que transferir o si te corresponde cobrar.
        </p>
      </Card>
    )
  }

  return (
    <div className="space-y-4" data-testid="daily-cash-compensation-business">
      <DailyCompensationCalendar
        cycles={cycles}
        selectedCycleId={selectedCycleId}
        paymentDueDayKeys={paymentDueDayKeys}
        onSelectCycle={(id) => void loadCycle(id)}
      />

      {cycle ? (
        <div className="rounded-lg border bg-muted/25 px-4 py-3 text-sm">
          <p className="font-medium">{cycleDayLabel(cycle.period_start, cycle.status)}</p>
          <p className="mt-1 text-muted-foreground">Efectivo del día entre comercios</p>
        </div>
      ) : null}

      {(payout?.admin_payout_cbu || payout?.admin_payout_alias) && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border px-4 py-3 text-sm">
          <Landmark className="h-4 w-4 text-muted-foreground" />
          <span>CBU admin: {payout.admin_payout_alias ?? payout.admin_payout_cbu}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => void copy("CBU", payout.admin_payout_alias ?? payout.admin_payout_cbu)}
          >
            Copiar
          </Button>
        </div>
      )}

      {myTransfers.length === 0 ? (
        <Card className="border-dashed p-8 text-center text-sm text-muted-foreground">
          No hay movimientos de efectivo para tus comercios en este día.
        </Card>
      ) : (
        myTransfers.map((transfer) => {
          const mustPay = transfer.direction === "BUSINESS_TO_ADMIN"
          const canDeclare = mustPay && isPaymentActionRequired(transfer.status)
          const canUpload =
            mustPay &&
            (isPaymentActionRequired(transfer.status) || transfer.status === "PROOF_SUBMITTED")
          return (
            <PaymentObligationCard
              key={transfer.id}
              title={transfer.business_name}
              subtitle={mustPay ? "Transferir al administrador" : "El administrador te transfiere"}
              amount={transfer.amount}
              tone={mustPay ? "pay" : "receive"}
              status={transfer.status}
              rejectionReason={transfer.rejection_reason}
              busy={busyTransferId === transfer.id}
              canDeclarePaid={canDeclare}
              canUploadProof={canUpload}
              canViewProof={transfer.has_proof}
              onDeclarePaid={() => void declarePaid(transfer)}
              onUploadProof={(file) => void uploadProof(transfer, file)}
              onViewProof={() => void viewProof(transfer.id)}
              onCopyAmount={() => void copy("Importe", String(Math.round(transfer.amount)))}
              onCopyCbu={
                mustPay
                  ? () => void copy("CBU", payout?.admin_payout_alias ?? payout?.admin_payout_cbu ?? "")
                  : undefined
              }
              copyCbuDisabled={!payout?.admin_payout_cbu && !payout?.admin_payout_alias}
              onViewDetail={() => setDetailTransfer(transfer)}
            />
          )
        })
      )}

      <Dialog open={Boolean(detailTransfer)} onOpenChange={(open) => !open && setDetailTransfer(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Detalle de compensacion</DialogTitle>
            <DialogDescription>Efectivo del dia — como se calculo el monto.</DialogDescription>
          </DialogHeader>
          {detailTransfer ? <DailyTransferAudit transfer={detailTransfer} /> : null}
        </DialogContent>
      </Dialog>
    </div>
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
