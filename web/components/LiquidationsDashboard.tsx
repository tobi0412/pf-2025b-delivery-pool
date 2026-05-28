"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import type { ComponentType, ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import {
  AlertCircle,
  Banknote,
  Check,
  Clipboard,
  ClipboardList,
  Eye,
  FileImage,
  Landmark,
  ReceiptText,
  Send,
  Store,
  UserCircle2,
  WalletCards,
} from "lucide-react"

type AuthFetch = (path: string, init?: RequestInit) => Promise<Response>

type LiquidationRow = {
  id: number
  pool_id: number
  period_start: string
  period_end: string
  status: "OPEN" | "CLOSED" | string
  created_at: string
  closed_at: string | null
}

type RiderHonorarioLine = {
  rider_id: number
  rider_name: string
  hours_billed: number
  gross_honorario: number
  penalties_total: number
  bonuses_total: number
  cash_compensation: number
  net_honorario: number
  slots_completed: number
}

type BusinessCostLine = {
  business_id: number
  business_name: string
  deliveries_count: number
  equal_share: number
  dynamic_share: number
  total_cost: number
}

type AdjustmentLine = {
  id: number
  rider_id: number
  type: string
  code: string
  amount: number
  order_id: number | null
  notes: string | null
}

type HonorarioPreview = {
  preview: boolean
  costo_total_pool: number
  reconciliation_ok: boolean
  riders: RiderHonorarioLine[]
  businesses: BusinessCostLine[]
  adjustments: AdjustmentLine[]
}

type CashBalanceLine = {
  business_id: number
  business_name: string
  cash_origin_total: number
  cash_destination_total: number
  net_balance: number
  action: "PAY_TO_ADMIN" | "RECEIVE_FROM_ADMIN" | "BALANCED"
}

type CashBalancePreview = {
  preview: boolean
  reconciliation_ok: boolean
  pool_cash_collected_total: number
  pool_cash_settled_confirmed_total: number
  lines: CashBalanceLine[]
}

type LiquidationSummary = {
  delivered_count: number
  cash_collected: number
  cash_settled: number
}

type PoolPayoutInfo = {
  admin_payout_cbu: string | null
  admin_payout_alias: string | null
  my_payout_cbu: string | null
  my_payout_alias: string | null
  rider_payouts: {
    rider_id: number
    rider_name: string
    payout_cbu: string | null
    payout_alias: string | null
  }[]
  business_payouts?: {
    business_id: number
    business_name: string
    payout_cbu: string | null
    payout_alias: string | null
  }[]
}

type CashCompensationTransfer = {
  id: number
  cycle_id: number
  business_id: number
  business_name: string
  direction: "BUSINESS_TO_ADMIN" | "ADMIN_TO_BUSINESS"
  amount: number
  status: "PENDING" | "PROOF_SUBMITTED" | "APPROVED" | "REJECTED" | "PAID"
  has_proof: boolean
  proof_uploaded_at: string | null
  reviewed_at: string | null
  rejection_reason: string | null
  admin_notes: string | null
  proof_deadline_at: string | null
}

type CashCompensationCycle = {
  id: number
  pool_id: number
  period_start: string
  period_end: string
  status: string
  inbound_total: number
  outbound_total: number
  inbound_approved_count: number
  inbound_total_count: number
  outbound_paid_count: number
  outbound_total_count: number
  transfers: CashCompensationTransfer[]
}

type PoolOption = {
  id: number
  name: string
  isAdmin: boolean
  myBusinessIds: number[]
}

type Props = {
  pools: PoolOption[]
  selectedPoolId: number | null
  onPoolChange: (poolId: number) => void
  authFetch: AuthFetch
  role: "admin" | "business" | "rider"
  riderId?: number | null
}

type DetailTarget =
  | { kind: "rider"; line: RiderHonorarioLine; payout?: PoolPayoutInfo["rider_payouts"][number] }
  | { kind: "business-cost"; line: BusinessCostLine }
  | {
      kind: "cash"
      line: CashBalanceLine
      transfer?: CashCompensationTransfer
      payout?: NonNullable<PoolPayoutInfo["business_payouts"]>[number]
    }
  | null

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 })

function formatMoney(value: number | null | undefined) {
  if (value == null || Number.isNaN(value)) return "-"
  return money.format(value)
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" })
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "-"
  return new Date(value).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })
}

function periodLabel(liq: LiquidationRow) {
  return `${formatDate(liq.period_start)} al ${formatDate(liq.period_end)}`
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    OPEN: "En curso",
    CLOSED: "Cerrada",
    PENDING: "Pendiente",
    PROOF_SUBMITTED: "Comprobante enviado",
    APPROVED: "Aprobado",
    REJECTED: "Rechazado",
    PAID: "Pagado",
    AWAITING_INBOUND: "Esperando comercios",
    AWAITING_OUTBOUND: "Pagos al comercio",
    CLOSED_WITH_EXCEPTIONS: "Cerrada con excepciones",
  }
  return labels[status] ?? status
}

function copyable(value: string | number | null | undefined) {
  if (value == null) return ""
  return typeof value === "number" ? String(Math.round(value)) : value
}

function payoutKey(liquidationId: number | null, riderId: number) {
  return `liquidation-rider-payout:${liquidationId ?? "none"}:${riderId}`
}

export default function LiquidationsDashboard({
  pools,
  selectedPoolId,
  onPoolChange,
  authFetch,
  role,
  riderId,
}: Props) {
  const pool = pools.find((p) => p.id === selectedPoolId) ?? null
  const isAdmin = role === "admin" && Boolean(pool?.isAdmin)
  const [liquidations, setLiquidations] = useState<LiquidationRow[]>([])
  const [selectedLiquidationId, setSelectedLiquidationId] = useState<number | null>(null)
  const [honorarios, setHonorarios] = useState<HonorarioPreview | null>(null)
  const [cashBalances, setCashBalances] = useState<CashBalancePreview | null>(null)
  const [summary, setSummary] = useState<LiquidationSummary | null>(null)
  const [payoutInfo, setPayoutInfo] = useState<PoolPayoutInfo | null>(null)
  const [cycle, setCycle] = useState<CashCompensationCycle | null>(null)
  const [detail, setDetail] = useState<DetailTarget>(null)
  const [busyTransferId, setBusyTransferId] = useState<number | null>(null)
  const [copyHint, setCopyHint] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [riderPayoutStatus, setRiderPayoutStatus] = useState<Record<number, string>>({})

  const selectedLiquidation = liquidations.find((l) => l.id === selectedLiquidationId) ?? null

  const loadPoolData = useCallback(async () => {
    if (!pool) return
    setError(null)
    const [liqsRes, payoutRes] = await Promise.all([
      authFetch(`/api/liquidations/pool/${pool.id}`),
      authFetch(`/api/pools/${pool.id}/payout-info`),
    ])
    if (liqsRes.ok) {
      const rows: LiquidationRow[] = await liqsRes.json()
      setLiquidations(rows)
      setSelectedLiquidationId((prev) => {
        if (prev && rows.some((l) => l.id === prev)) return prev
        return rows.find((l) => l.status === "OPEN")?.id ?? rows[0]?.id ?? null
      })
    } else {
      setError(await liqsRes.text())
    }
    if (payoutRes.ok) setPayoutInfo(await payoutRes.json())

    const cycleRes = isAdmin
      ? await authFetch(`/api/pools/${pool.id}/cash-compensation/cycles`)
      : await authFetch(`/api/pools/${pool.id}/cash-compensation/current`)
    if (cycleRes.ok) {
      const data = await cycleRes.json()
      setCycle(Array.isArray(data) ? data[0] ?? null : data)
    } else {
      setCycle(null)
    }
  }, [authFetch, isAdmin, pool])

  const loadLiquidationDetail = useCallback(async () => {
    if (!pool || selectedLiquidationId == null) return
    const cashPath = isAdmin
      ? `/api/liquidations/${selectedLiquidationId}/cash-balances/matrix`
      : `/api/liquidations/${selectedLiquidationId}/cash-balances`
    const [hRes, cRes, sRes] = await Promise.all([
      authFetch(`/api/liquidations/${selectedLiquidationId}/honorarios`),
      authFetch(cashPath),
      authFetch(`/api/liquidations/${selectedLiquidationId}/summary`),
    ])
    if (hRes.ok) setHonorarios(await hRes.json())
    if (cRes.ok) setCashBalances(await cRes.json())
    else setCashBalances(null)
    if (sRes.ok) setSummary(await sRes.json())
  }, [authFetch, isAdmin, pool, selectedLiquidationId])

  useEffect(() => {
    void loadPoolData()
  }, [loadPoolData])

  useEffect(() => {
    void loadLiquidationDetail()
  }, [loadLiquidationDetail])

  useEffect(() => {
    if (!honorarios || selectedLiquidationId == null) return
    const next: Record<number, string> = {}
    for (const r of honorarios.riders) {
      next[r.rider_id] = window.localStorage.getItem(payoutKey(selectedLiquidationId, r.rider_id)) ?? "PENDING"
    }
    setRiderPayoutStatus(next)
  }, [honorarios, selectedLiquidationId])

  const riderLines = useMemo(() => {
    if (!honorarios) return []
    if (role === "rider" && riderId != null) return honorarios.riders.filter((r) => r.rider_id === riderId)
    return honorarios.riders
  }, [honorarios, riderId, role])

  const businessCostLines = useMemo(() => {
    if (!honorarios || !pool) return []
    if (isAdmin) return honorarios.businesses
    return honorarios.businesses.filter((b) => pool.myBusinessIds.includes(b.business_id))
  }, [honorarios, isAdmin, pool])

  const cashLines = useMemo(() => {
    if (!cashBalances || !pool) return []
    if (isAdmin) return cashBalances.lines
    return cashBalances.lines.filter((l) => pool.myBusinessIds.includes(l.business_id))
  }, [cashBalances, isAdmin, pool])

  const transferByBusiness = useMemo(() => {
    const map = new Map<number, CashCompensationTransfer>()
    for (const transfer of cycle?.transfers ?? []) {
      map.set(transfer.business_id, transfer)
    }
    return map
  }, [cycle])

  const riderPayoutById = useMemo(() => {
    const map = new Map<number, PoolPayoutInfo["rider_payouts"][number]>()
    for (const payout of payoutInfo?.rider_payouts ?? []) map.set(payout.rider_id, payout)
    return map
  }, [payoutInfo])

  const businessPayoutById = useMemo(() => {
    const map = new Map<number, NonNullable<PoolPayoutInfo["business_payouts"]>[number]>()
    for (const payout of payoutInfo?.business_payouts ?? []) map.set(payout.business_id, payout)
    return map
  }, [payoutInfo])

  const copy = async (label: string, value: string | number | null | undefined) => {
    const text = copyable(value)
    if (!text) return
    await navigator.clipboard.writeText(text)
    setCopyHint(`${label} copiado`)
    window.setTimeout(() => setCopyHint(null), 1600)
  }

  const setRiderStatus = (r: RiderHonorarioLine, status: string) => {
    if (selectedLiquidationId != null) {
      window.localStorage.setItem(payoutKey(selectedLiquidationId, r.rider_id), status)
    }
    setRiderPayoutStatus((prev) => ({ ...prev, [r.rider_id]: status }))
  }

  const uploadProof = async (transfer: CashCompensationTransfer, file: File | null | undefined) => {
    if (!file) return
    setBusyTransferId(transfer.id)
    setError(null)
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await authFetch(`/api/cash-compensation/transfers/${transfer.id}/proof`, {
        method: "POST",
        body: form,
      })
      if (!res.ok) throw new Error(await res.text())
      await loadPoolData()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir el comprobante")
    } finally {
      setBusyTransferId(null)
    }
  }

  const reviewTransfer = async (transfer: CashCompensationTransfer, approved: boolean) => {
    setBusyTransferId(transfer.id)
    setError(null)
    try {
      const res = await authFetch(`/api/cash-compensation/transfers/${transfer.id}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved, reason: approved ? null : "Revisar comprobante" }),
      })
      if (!res.ok) throw new Error(await res.text())
      await loadPoolData()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar el estado")
    } finally {
      setBusyTransferId(null)
    }
  }

  if (!pool) {
    return (
      <Card className="border-dashed p-10 text-center">
        <WalletCards className="mx-auto h-10 w-10 text-muted-foreground" />
        <p className="mt-3 font-semibold">No hay pool para liquidar</p>
        <p className="mt-1 text-sm text-muted-foreground">Cuando tu cuenta forme parte de un pool, aparece aca.</p>
      </Card>
    )
  }

  const totalRiders = riderLines.reduce((acc, r) => acc + (r.net_honorario ?? 0), 0)
  const totalBusinessCosts = businessCostLines.reduce((acc, b) => acc + (b.total_cost ?? 0), 0)
  const totalCashToPay = cashLines.reduce((acc, l) => acc + Math.max(l.net_balance, 0), 0)
  const totalCashToReceive = cashLines.reduce((acc, l) => acc + Math.abs(Math.min(l.net_balance, 0)), 0)

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-lg border border-border/70 bg-card shadow-xl">
        <div className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#f59e0b,#111827,#14b8a6)]" />
        <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              Mesa de liquidaciones
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Liquidaciones</h1>
              <Badge variant={isAdmin ? "default" : "secondary"}>
                {isAdmin ? "Admin" : role === "rider" ? "Repartidor" : "Comercio"}
              </Badge>
            </div>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {isAdmin
                ? "Pagos a repartidores, compensaciones entre comercios, estados y comprobantes en una sola pantalla."
                : role === "rider"
                  ? "Tu cobro del periodo y el detalle de como se calculo."
                  : "Tu saldo con el pool y el detalle de costos de honorarios, sin datos bancarios de repartidores."}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {pools.length > 1 ? (
              <div className="space-y-1.5">
                <Label className="text-xs">Pool</Label>
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={pool.id}
                  onChange={(e) => onPoolChange(Number(e.target.value))}
                >
                  {pools.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label className="text-xs">Periodo</Label>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={selectedLiquidationId ?? ""}
                onChange={(e) => setSelectedLiquidationId(Number(e.target.value))}
              >
                {liquidations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {periodLabel(l)} · {statusLabel(l.status)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {error ? (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4" />
          {error}
        </div>
      ) : null}
      {copyHint ? (
        <div className="fixed bottom-5 right-5 z-50 rounded-md bg-foreground px-3 py-2 text-xs font-medium text-background shadow-lg">
          {copyHint}
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-4">
        <Metric icon={UserCircle2} label="A motos" value={formatMoney(totalRiders)} />
        <Metric icon={Store} label="Costo comercios" value={formatMoney(totalBusinessCosts)} />
        <Metric icon={Send} label="Comercios pagan" value={formatMoney(totalCashToPay)} />
        <Metric icon={Banknote} label="Comercios cobran" value={formatMoney(totalCashToReceive)} />
      </div>

      {selectedLiquidation && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/25 px-4 py-3 text-sm">
          <span>
            {periodLabel(selectedLiquidation)} · {statusLabel(selectedLiquidation.status)}
            {honorarios?.preview ? " · preview en vivo" : ""}
          </span>
          <span className="text-muted-foreground">
            {summary ? `${summary.delivered_count} entregas · ${formatMoney(summary.cash_collected)} efectivo` : ""}
          </span>
        </div>
      )}

      <section className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Panel icon={UserCircle2} title={role === "rider" ? "Mi cobro" : "Honorarios a repartidores"}>
          <div className="space-y-3">
            {riderLines.length === 0 ? (
              <EmptyLine text="Sin honorarios calculados para este periodo." />
            ) : (
              riderLines.map((r) => {
                const payout = riderPayoutById.get(r.rider_id)
                const state = riderPayoutStatus[r.rider_id] ?? "PENDING"
                return (
                  <div key={r.rider_id} className="rounded-lg border bg-background p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{r.rider_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {r.hours_billed} h · {r.slots_completed} turnos · neto {formatMoney(r.net_honorario)}
                        </p>
                      </div>
                      <Badge variant={state === "PAID" ? "default" : "secondary"}>{statusLabel(state)}</Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {isAdmin ? (
                        <>
                          <IconButton label="Copiar importe" icon={Clipboard} onClick={() => void copy("Importe", r.net_honorario)} />
                          <IconButton label="Copiar CBU" icon={Landmark} onClick={() => void copy("CBU", payout?.payout_cbu)} disabled={!payout?.payout_cbu} />
                          <select
                            className="h-9 rounded-md border border-input bg-background px-2 text-xs"
                            value={state}
                            onChange={(e) => setRiderStatus(r, e.target.value)}
                          >
                            <option value="PENDING">Pendiente</option>
                            <option value="PAID">Pagado</option>
                          </select>
                        </>
                      ) : null}
                      <IconButton
                        label="Ver detalle"
                        icon={Eye}
                        onClick={() => setDetail({ kind: "rider", line: r, payout })}
                      />
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </Panel>

        <Panel icon={Store} title={isAdmin ? "Comercios y efectivo" : "Mi comercio con el pool"}>
          <div className="space-y-3">
            {cashLines.length === 0 ? (
              <EmptyLine text="Sin saldos de efectivo para este periodo." />
            ) : (
              cashLines.map((line) => {
                const transfer = transferByBusiness.get(line.business_id)
                const payout = businessPayoutById.get(line.business_id)
                const shouldCopyBusinessCbu = isAdmin && line.action === "RECEIVE_FROM_ADMIN"
                const shouldCopyAdminCbu = !isAdmin && line.action === "PAY_TO_ADMIN"
                return (
                  <div key={line.business_id} className="rounded-lg border bg-background p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{line.business_name}</p>
                        <p className="text-xs text-muted-foreground">
                          Balance {formatMoney(line.net_balance)} · {cashActionText(line)}
                        </p>
                      </div>
                      <Badge variant={transfer?.status === "APPROVED" || transfer?.status === "PAID" ? "default" : "secondary"}>
                        {transfer ? statusLabel(transfer.status) : "Sin transferencia"}
                      </Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <IconButton label="Copiar importe" icon={Clipboard} onClick={() => void copy("Importe", Math.abs(line.net_balance))} disabled={line.action === "BALANCED"} />
                      {shouldCopyBusinessCbu ? (
                        <IconButton label="Copiar CBU" icon={Landmark} onClick={() => void copy("CBU", payout?.payout_cbu)} disabled={!payout?.payout_cbu} />
                      ) : null}
                      {shouldCopyAdminCbu ? (
                        <IconButton label="Copiar CBU" icon={Landmark} onClick={() => void copy("CBU", payoutInfo?.admin_payout_cbu)} disabled={!payoutInfo?.admin_payout_cbu} />
                      ) : null}
                      {transfer && canUploadTransferProof(transfer, isAdmin) ? (
                        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-xs font-medium shadow-sm hover:bg-muted">
                          <FileImage className="h-3.5 w-3.5" />
                          Comprobante
                          <Input
                            type="file"
                            accept="image/*,application/pdf"
                            className="hidden"
                            disabled={busyTransferId === transfer.id}
                            onChange={(e) => void uploadProof(transfer, e.target.files?.[0])}
                          />
                        </label>
                      ) : null}
                      {isAdmin && transfer?.status === "PROOF_SUBMITTED" ? (
                        <>
                          <IconButton label="Aprobar" icon={Check} onClick={() => void reviewTransfer(transfer, true)} />
                          <Button size="sm" variant="outline" className="h-9 text-xs" onClick={() => void reviewTransfer(transfer, false)}>
                            Rechazar
                          </Button>
                        </>
                      ) : null}
                      <IconButton
                        label="Ver detalle"
                        icon={Eye}
                        onClick={() => setDetail({ kind: "cash", line, transfer, payout })}
                      />
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </Panel>
      </section>

      {role !== "rider" ? (
        <Panel icon={ReceiptText} title={isAdmin ? "Detalle de costos por comercio" : "Detalle de mi costo"}>
          <div className="grid gap-3 md:grid-cols-2">
            {businessCostLines.map((line) => (
              <button
                key={line.business_id}
                type="button"
                className="rounded-lg border bg-background p-4 text-left transition hover:border-primary/30 hover:bg-muted/20"
                onClick={() => setDetail({ kind: "business-cost", line })}
              >
                <p className="font-semibold">{line.business_name}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {line.deliveries_count} entregas · total {formatMoney(line.total_cost)}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  Igualitario {formatMoney(line.equal_share)} · Dinamico {formatMoney(line.dynamic_share)}
                </p>
              </button>
            ))}
          </div>
        </Panel>
      ) : null}

      <DetailDialog detail={detail} onOpenChange={(open) => !open && setDetail(null)} />
    </div>
  )
}

function Metric({ icon: Icon, label, value }: { icon: ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <Card className="rounded-lg border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-md bg-muted">
          <Icon className="h-4 w-4 text-foreground" />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="truncate text-lg font-bold">{value}</p>
        </div>
      </div>
    </Card>
  )
}

function Panel({
  icon: Icon,
  title,
  children,
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  children: ReactNode
}) {
  return (
    <Card className="overflow-hidden rounded-lg border bg-card shadow-sm">
      <div className="flex items-center gap-2 border-b bg-muted/25 px-4 py-3">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <h2 className="font-semibold">{title}</h2>
      </div>
      <div className="p-4">{children}</div>
    </Card>
  )
}

function IconButton({
  label,
  icon: Icon,
  onClick,
  disabled,
}: {
  label: string
  icon: ComponentType<{ className?: string }>
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Button type="button" size="sm" variant="outline" className="h-9 gap-2 text-xs" onClick={onClick} disabled={disabled}>
      <Icon className="h-3.5 w-3.5" />
      {label}
    </Button>
  )
}

function EmptyLine({ text }: { text: string }) {
  return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{text}</p>
}

function cashActionText(line: CashBalanceLine) {
  if (line.action === "PAY_TO_ADMIN") return "paga al admin"
  if (line.action === "RECEIVE_FROM_ADMIN") return "cobra del admin"
  return "sin movimiento"
}

function canUploadTransferProof(transfer: CashCompensationTransfer, isAdmin: boolean) {
  if (transfer.direction === "BUSINESS_TO_ADMIN") {
    return !isAdmin && (transfer.status === "PENDING" || transfer.status === "REJECTED")
  }
  return isAdmin && transfer.status === "PENDING"
}

function DetailDialog({
  detail,
  onOpenChange,
}: {
  detail: DetailTarget
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={Boolean(detail)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Detalle</DialogTitle>
          <DialogDescription>Calculo y datos operativos de la linea seleccionada.</DialogDescription>
        </DialogHeader>
        {detail?.kind === "rider" ? (
          <div className="space-y-4">
            <DetailHeader title={detail.line.rider_name} subtitle={`Neto ${formatMoney(detail.line.net_honorario)}`} />
            <DetailGrid
              rows={[
                ["Horas facturadas", String(detail.line.hours_billed)],
                ["Turnos completados", String(detail.line.slots_completed)],
                ["Bruto", formatMoney(detail.line.gross_honorario)],
                ["Penalizaciones", formatMoney(detail.line.penalties_total)],
                ["Bonificaciones", formatMoney(detail.line.bonuses_total)],
                ["Compensacion efectivo", formatMoney(detail.line.cash_compensation)],
                ["CBU", detail.payout?.payout_cbu ?? "No informado"],
                ["Alias", detail.payout?.payout_alias ?? "No informado"],
              ]}
            />
          </div>
        ) : null}
        {detail?.kind === "business-cost" ? (
          <div className="space-y-4">
            <DetailHeader title={detail.line.business_name} subtitle={`Costo total ${formatMoney(detail.line.total_cost)}`} />
            <DetailGrid
              rows={[
                ["Entregas", String(detail.line.deliveries_count)],
                ["Parte igualitaria", formatMoney(detail.line.equal_share)],
                ["Parte dinamica", formatMoney(detail.line.dynamic_share)],
                ["Total", formatMoney(detail.line.total_cost)],
              ]}
            />
          </div>
        ) : null}
        {detail?.kind === "cash" ? (
          <div className="space-y-4">
            <DetailHeader title={detail.line.business_name} subtitle={`Balance ${formatMoney(detail.line.net_balance)}`} />
            <DetailGrid
              rows={[
                ["Efectivo origen", formatMoney(detail.line.cash_origin_total)],
                ["Efectivo destino", formatMoney(detail.line.cash_destination_total)],
                ["Accion", cashActionText(detail.line)],
                ["Estado", detail.transfer ? statusLabel(detail.transfer.status) : "Sin transferencia"],
                ["Comprobante", detail.transfer?.has_proof ? "Cargado" : "No cargado"],
                ["Subido", formatDateTime(detail.transfer?.proof_uploaded_at)],
                ["CBU comercio", detail.payout?.payout_cbu ?? "No informado"],
                ["Alias comercio", detail.payout?.payout_alias ?? "No informado"],
              ]}
            />
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function DetailHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="rounded-lg border bg-muted/25 p-4">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
    </div>
  )
}

function DetailGrid({ rows }: { rows: [string, string][] }) {
  return (
    <div className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="bg-background p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-1 break-words text-sm font-medium">{value}</p>
        </div>
      ))}
    </div>
  )
}
