"use client"

import { useCallback, useEffect, useMemo, useReducer } from "react"
import type { ComponentType, Dispatch, ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  AlertCircle,
  Banknote,
  CalendarDays,
  Check,
  Clipboard,
  ClipboardList,
  Eye,
  FileImage,
  Landmark,
  Store,
  UserCircle2,
  WalletCards,
  X,
} from "lucide-react"
import DailyCashCompensationBusinessPanel from "@/components/DailyCashCompensationBusinessPanel"
import PaymentObligationCard from "@/components/PaymentObligationCard"
import { ProofPreviewDialog, useProofPreview } from "@/components/ProofPreviewDialog"
import WhatsAppContactButton from "@/components/WhatsAppContactButton"
import PoolDailyCashCompensationSection from "@/components/PoolDailyCashCompensationSection"
import {
  adminInboundSubtitle,
  isPaymentActionRequired,
  isPaymentAwaitingReview,
  payerSubtitle,
} from "@/lib/payment-flow"
import {
  getStoredMainSection,
  getStoredWeeklyLiquidationId,
  setStoredMainSection,
  setStoredWeeklyLiquidationId,
} from "@/lib/liquidaciones-preferences"
import { hasUploadedProof } from "@/lib/payment-proof"
import {
  initialLiquidationsDashboardDataState,
  initialLiquidationsDashboardUiState,
  liquidationsDashboardDataReducer,
  liquidationsDashboardUiReducer,
  type LiquidationsDashboardDataAction,
  type LiquidationsDashboardDataState,
  type LiquidationsDashboardUiAction,
  type LiquidationDashboardBusinessCostLine,
  type LiquidationDashboardBusinessServicePayment,
  type LiquidationDashboardDetailTarget,
  type LiquidationDashboardMainSection,
  type LiquidationDashboardPayoutInfo,
  type LiquidationDashboardRiderPayLine,
  type LiquidationDashboardRiderPayPreview,
  type LiquidationDashboardRiderPayout,
  type LiquidationDashboardRow,
  type LiquidationDashboardSummary,
} from "@/components/liquidations-dashboard-state"

type LiquidationRow = LiquidationDashboardRow
type RiderPayLine = LiquidationDashboardRiderPayLine
type BusinessCostLine = LiquidationDashboardBusinessCostLine
type RiderPayPreview = LiquidationDashboardRiderPayPreview
type LiquidationSummary = LiquidationDashboardSummary
type PoolPayoutInfo = LiquidationDashboardPayoutInfo
type RiderPayout = LiquidationDashboardRiderPayout
type BusinessServicePayment = LiquidationDashboardBusinessServicePayment
type DetailTarget = LiquidationDashboardDetailTarget
type MainSection = LiquidationDashboardMainSection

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

type AuthFetch = (path: string, init?: RequestInit) => Promise<Response>

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 })
const weeklyBadge = <Badge variant="neutral">Semanal</Badge>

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
    PROOF_SUBMITTED: "En revisión",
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
  const [data, dispatchData] = useReducer(
    liquidationsDashboardDataReducer,
    initialLiquidationsDashboardDataState,
  )
  const [ui, dispatchUi] = useReducer(liquidationsDashboardUiReducer, initialLiquidationsDashboardUiState)
  const proofPreview = useProofPreview()

  const selectedLiquidation = data.liquidations.find((l) => l.id === data.selectedLiquidationId) ?? null

  const loadPoolData = useCallback(async () => {
    if (!pool) return
    dispatchData({ type: "load_pool_start" })
    try {
      const [liqsRes, payoutRes] = await Promise.all([
        authFetch(`/api/liquidations/pool/${pool.id}`),
        authFetch(`/api/pools/${pool.id}/payout-info`),
      ])
      const payoutInfo = payoutRes.ok ? ((await payoutRes.json()) as PoolPayoutInfo) : null
      if (liqsRes.ok) {
        const rows: LiquidationRow[] = await liqsRes.json()
        const storedId = getStoredWeeklyLiquidationId(pool.id)
        const prev = data.selectedLiquidationId
        let nextSelectedId: number | null = null
        if (storedId != null && rows.some((l) => l.id === storedId)) nextSelectedId = storedId
        else if (prev && rows.some((l) => l.id === prev)) nextSelectedId = prev
        else nextSelectedId = rows.find((l) => l.status === "OPEN")?.id ?? rows[0]?.id ?? null
        dispatchData({
          type: "load_pool_success",
          liquidations: rows,
          selectedLiquidationId: nextSelectedId,
          payoutInfo,
        })
      } else {
        dispatchData({ type: "set_error", error: await liqsRes.text() })
        if (payoutInfo) {
          dispatchData({
            type: "load_pool_success",
            liquidations: data.liquidations,
            selectedLiquidationId: data.selectedLiquidationId,
            payoutInfo,
          })
        }
      }
    } finally {
      dispatchData({ type: "load_pool_end" })
    }
  }, [authFetch, data.liquidations, data.selectedLiquidationId, pool])

  const loadLiquidationDetail = useCallback(async () => {
    if (!pool || data.selectedLiquidationId == null || ui.mainSection !== "weekly") return
    dispatchData({ type: "load_detail_start" })
    try {
      const requests: Promise<Response>[] = [
        authFetch(`/api/liquidations/${data.selectedLiquidationId}/rider-pay`),
        authFetch(`/api/liquidations/${data.selectedLiquidationId}/summary`),
        authFetch(`/api/liquidations/${data.selectedLiquidationId}/business-service-payments`),
      ]
      if (isAdmin) {
        requests.push(authFetch(`/api/liquidations/${data.selectedLiquidationId}/rider-payouts`))
      }
      const results = await Promise.all(requests)
      const hRes = results[0]
      const sRes = results[1]
      const bspRes = results[2]
      const pRes = isAdmin ? results[3] : null
      let honorarios: RiderPayPreview | null = null
      let summary: LiquidationSummary | null = null
      let businessServicePayments: BusinessServicePayment[] = []
      let riderPayouts: RiderPayout[] = []
      if (hRes.ok) honorarios = await hRes.json()
      if (sRes.ok) summary = await sRes.json()
      if (bspRes.ok) {
        businessServicePayments = await bspRes.json()
        const pending = businessServicePayments.some((p) => {
          if (isAdmin) return p.status === "PROOF_SUBMITTED"
          return (
            pool.myBusinessIds.includes(p.business_id) &&
            (p.status === "PENDING" || p.status === "REJECTED")
          )
        })
        dispatchData({
          type: "update_liquidation_pending",
          liquidationId: data.selectedLiquidationId,
          pending,
        })
      }
      if (isAdmin && pRes?.ok) {
        riderPayouts = await pRes.json()
      } else if (isAdmin && pRes && !pRes.ok) {
        dispatchData({ type: "set_error", error: await pRes.text() })
      }
      dispatchData({
        type: "load_detail_success",
        honorarios,
        summary,
        businessServicePayments,
        riderPayouts,
      })
    } finally {
      dispatchData({ type: "load_detail_end" })
    }
  }, [authFetch, data.selectedLiquidationId, isAdmin, pool, ui.mainSection])

  useEffect(() => {
    void loadPoolData()
  }, [loadPoolData])

  useEffect(() => {
    if (ui.mainSection === "weekly") void loadLiquidationDetail()
  }, [loadLiquidationDetail, ui.mainSection])

  const riderLines = useMemo(() => {
    if (!data.honorarios) return []
    if (role === "rider" && riderId != null) return data.honorarios.riders.filter((r) => r.rider_id === riderId)
    return data.honorarios.riders
  }, [data.honorarios, riderId, role])

  const riderPaymentById = useMemo(() => {
    const map = new Map<number, RiderPayout>()
    for (const payout of data.riderPayouts) map.set(payout.rider_id, payout)
    return map
  }, [data.riderPayouts])

  const filteredRiderLines = useMemo(() => {
    if (ui.riderFilter === "paid") {
      return riderLines.filter((r) => riderPaymentById.get(r.rider_id)?.status === "PAID")
    }
    if (ui.riderFilter === "unpaid") {
      return riderLines.filter((r) => riderPaymentById.get(r.rider_id)?.status !== "PAID")
    }
    return riderLines
  }, [riderLines, riderPaymentById, ui.riderFilter])

  const businessCostLines = useMemo(() => {
    if (!data.honorarios || !pool) return []
    if (isAdmin) return data.honorarios.businesses
    return data.honorarios.businesses.filter((b) => pool.myBusinessIds.includes(b.business_id))
  }, [data.honorarios, isAdmin, pool])

  const weeklyAudit = useMemo(() => {
    if (!data.honorarios || isAdmin) return null
    const poolDeliveries = data.honorarios.businesses.reduce((acc, b) => acc + (b.deliveries_count ?? 0), 0)
    const myDeliveries = businessCostLines.reduce((acc, b) => acc + (b.deliveries_count ?? 0), 0)
    const poolHours = data.honorarios.riders.reduce((acc, r) => acc + Number(r.hours_billed ?? 0), 0)
    const myLine = businessCostLines[0]
    return {
      poolDeliveries,
      myDeliveries,
      poolHours,
      poolTotalCost: data.honorarios.pool_total_cost,
      equalShareRatio: (data.honorarios as RiderPayPreview & { equal_share_ratio?: number }).equal_share_ratio,
      myEqualShare: myLine?.equal_share ?? 0,
      myDynamicShare: myLine?.dynamic_share ?? 0,
      deliveredCount: data.summary?.orders_delivered_count ?? poolDeliveries,
    }
  }, [businessCostLines, data.honorarios, data.summary, isAdmin])

  const businessServicePaymentById = useMemo(() => {
    const map = new Map<number, BusinessServicePayment>()
    for (const payment of data.businessServicePayments) map.set(payment.business_id, payment)
    return map
  }, [data.businessServicePayments])

  const riderPayoutById = useMemo(() => {
    const map = new Map<number, PoolPayoutInfo["rider_payouts"][number]>()
    for (const payout of data.payoutInfo?.rider_payouts ?? []) map.set(payout.rider_id, payout)
    return map
  }, [data.payoutInfo])

  const copy = async (label: string, value: string | number | null | undefined) => {
    const text = copyable(value)
    if (!text) return
    await navigator.clipboard.writeText(text)
    dispatchUi({ type: "set_copy_hint", copyHint: `${label} copiado` })
    window.setTimeout(() => dispatchUi({ type: "set_copy_hint", copyHint: null }), 1600)
  }

  const markRiderPaid = async (r: RiderPayLine) => {
    if (data.selectedLiquidationId == null) return
    dispatchUi({ type: "set_busy_rider_id", busyRiderId: r.rider_id })
    dispatchData({ type: "set_error", error: null })
    try {
      const res = await authFetch(
        `/api/liquidations/${data.selectedLiquidationId}/rider-payouts/${r.rider_id}/mark-paid`,
        { method: "POST" },
      )
      if (!res.ok) throw new Error(await res.text())
      const saved: RiderPayout = await res.json()
      dispatchData({ type: "merge_rider_payouts", incoming: [saved] })
      dispatchUi({ type: "set_copy_hint", copyHint: `Pago registrado para ${r.rider_name}` })
      window.setTimeout(() => dispatchUi({ type: "set_copy_hint", copyHint: null }), 1800)
      await loadLiquidationDetail()
    } catch (e) {
      dispatchData({ type: "set_error", error: e instanceof Error ? e.message : "No se pudo registrar el pago" })
    } finally {
      dispatchUi({ type: "set_busy_rider_id", busyRiderId: null })
    }
  }

  const uploadRiderPayoutProof = async (r: RiderPayLine, file: File | null | undefined) => {
    if (data.selectedLiquidationId == null || !file) return
    dispatchUi({ type: "set_busy_rider_id", busyRiderId: r.rider_id })
    dispatchData({ type: "set_error", error: null })
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await authFetch(
        `/api/liquidations/${data.selectedLiquidationId}/rider-payouts/${r.rider_id}/proof`,
        { method: "POST", body: form },
      )
      if (!res.ok) throw new Error(await res.text())
      const saved: RiderPayout = await res.json()
      dispatchData({ type: "merge_rider_payouts", incoming: [saved] })
      dispatchUi({ type: "set_copy_hint", copyHint: `Comprobante registrado para ${r.rider_name}` })
      window.setTimeout(() => dispatchUi({ type: "set_copy_hint", copyHint: null }), 1800)
      await loadLiquidationDetail()
    } catch (e) {
      dispatchData({ type: "set_error", error: e instanceof Error ? e.message : "No se pudo subir el comprobante" })
    } finally {
      dispatchUi({ type: "set_busy_rider_id", busyRiderId: null })
    }
  }

  const viewRiderPayoutProof = async (r: RiderPayLine) => {
    if (data.selectedLiquidationId == null) return
    try {
      await proofPreview.openProof(
        () =>
          authFetch(
            `/api/liquidations/${data.selectedLiquidationId}/rider-payouts/${r.rider_id}/proof`,
          ),
        "Comprobante de pago",
        r.rider_name,
      )
    } catch (e) {
      dispatchData({ type: "set_error", error: e instanceof Error ? e.message : "No se pudo abrir el comprobante" })
    }
  }

  const {
    submitBusinessServicePayment,
    uploadBusinessServiceProof,
    reviewBusinessServicePayment,
    viewBusinessServiceProof,
  } = useBusinessServicePaymentActions({
    data,
    dispatchData,
    dispatchUi,
    authFetch,
    loadLiquidationDetail,
    proofPreview,
  })


  if (!pool) {
    return (
      <Card className="border-dashed p-10 text-center">
        <WalletCards className="mx-auto h-10 w-10 text-muted-foreground" />
        <p className="mt-3 font-semibold">No hay pool para liquidar</p>
        <p className="mt-1 text-sm text-muted-foreground">Cuando tu cuenta forme parte de un pool, aparece aca.</p>
      </Card>
    )
  }

  const totalRiders = riderLines.reduce((acc, r) => acc + (r.net_honorarium ?? 0), 0)
  const totalBusinessCosts = businessCostLines.reduce((acc, b) => acc + (b.total_cost ?? 0), 0)
  const myWeeklyCost = businessCostLines.reduce((acc, b) => acc + (b.total_cost ?? 0), 0)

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
              <Badge variant="neutral">
                {isAdmin ? "Admin" : role === "rider" ? "Repartidor" : "Comercio"}
              </Badge>
            </div>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {ui.mainSection === "weekly"
                ? isAdmin
                  ? "Cierre semanal: pagos a motos y costo del servicio por comercio."
                  : "Lo que tu comercio debe pagar por el servicio del pool en la semana."
                : isAdmin
                  ? "Efectivo del dia entre comercios: montos, comprobantes y estados."
                  : "Compensacion diaria de efectivo: transferi al admin o revisa lo que te corresponde."}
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
            {ui.mainSection === "weekly" ? (
              <div className="space-y-1.5">
                <Label className="text-xs">Periodo semanal</Label>
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={data.selectedLiquidationId ?? ""}
                  onChange={(e) => {
                    const id = Number(e.target.value)
                    dispatchData({ type: "set_selected_liquidation_id", selectedLiquidationId: id })
                    if (pool) setStoredWeeklyLiquidationId(pool.id, id)
                  }}
                >
                  {data.liquidations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {data.liquidationPendingIds.has(l.id) ? "● " : ""}
                      {periodLabel(l)} · {statusLabel(l.status)}
                      {data.liquidationPendingIds.has(l.id) ? " · pendiente" : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-2 rounded-lg border bg-muted/20 p-1">
        <Button
          type="button"
          size="sm"
          variant={ui.mainSection === "weekly" ? "default" : "ghost"}
          className="gap-2"
          onClick={() => {
            dispatchUi({ type: "set_main_section", mainSection: "weekly" })
            setStoredMainSection("weekly")
          }}
        >
          <CalendarDays className="h-4 w-4" />
          Liquidacion semanal
        </Button>
        {role !== "rider" ? (
          <Button
            type="button"
            size="sm"
            variant={ui.mainSection === "daily" ? "default" : "ghost"}
            className="gap-2"
            onClick={() => {
              dispatchUi({ type: "set_main_section", mainSection: "daily" })
              setStoredMainSection("daily")
            }}
          >
            <Banknote className="h-4 w-4" />
            Compensacion diaria
          </Button>
        ) : null}
      </div>

      {data.error ? (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4" />
          {data.error}
        </div>
      ) : null}
      {ui.copyHint ? (
        <div className="fixed bottom-5 right-5 z-50 rounded-md bg-foreground px-3 py-2 text-xs font-medium text-background shadow-lg">
          {ui.copyHint}
        </div>
      ) : null}

      {ui.mainSection === "weekly" ? (
        data.loadingPool && data.liquidations.length === 0 ? (
          <LiquidationsLoadingPanel message="Cargando periodos de liquidación…" />
        ) : (
        <div className="relative space-y-6">
          {data.loadingDetail ? (
            <div
              className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/30 px-4 py-3 text-sm text-muted-foreground"
              role="status"
              aria-live="polite"
            >
              <Spinner className="h-4 w-4" />
              Calculando liquidación del periodo…
            </div>
          ) : null}
      <div className={`grid gap-3 ${isAdmin ? "md:grid-cols-2" : "md:grid-cols-1"}`}>
        {data.loadingDetail && !data.honorarios ? (
          <>
            {isAdmin ? <MetricSkeleton /> : null}
            <MetricSkeleton />
          </>
        ) : (
          <>
        {isAdmin ? <Metric icon={UserCircle2} label="A motos" value={formatMoney(totalRiders)} /> : null}
        <Metric
          icon={Store}
          label={isAdmin ? "Costo comercios" : "Mi costo semanal"}
          value={formatMoney(isAdmin ? totalBusinessCosts : myWeeklyCost)}
        />
          </>
        )}
      </div>

      {weeklyAudit ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <AuditMetric label="Pedidos del pool" value={String(weeklyAudit.poolDeliveries)} />
          <AuditMetric label="Mis pedidos" value={String(weeklyAudit.myDeliveries)} />
          <AuditMetric label="Horas moto pool" value={`${weeklyAudit.poolHours.toFixed(1)} h`} />
          <AuditMetric label="Costo total pool" value={formatMoney(weeklyAudit.poolTotalCost)} />
          <AuditMetric label="Mi parte fija" value={formatMoney(weeklyAudit.myEqualShare)} />
          <AuditMetric label="Mi parte por pedidos" value={formatMoney(weeklyAudit.myDynamicShare)} />
          <AuditMetric
            label="Ratio reparto fijo"
            value={
              weeklyAudit.equalShareRatio != null
                ? `${(Number(weeklyAudit.equalShareRatio) * 100).toFixed(0)}%`
                : "-"
            }
          />
          <AuditMetric label="Entregas periodo" value={String(weeklyAudit.deliveredCount)} />
        </div>
      ) : null}

      {selectedLiquidation && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/25 px-4 py-3 text-sm">
          <span>
            {periodLabel(selectedLiquidation)} · {statusLabel(selectedLiquidation.status)}
            {data.honorarios?.preview ? " · preview en vivo" : ""}
          </span>
          <span className="text-muted-foreground">
            {data.summary != null
              ? `${data.summary.orders_delivered_count} entregas en el periodo`
              : ""}
          </span>
        </div>
      )}

      {isAdmin && (
        <div className="flex flex-wrap gap-2 rounded-lg border bg-muted/20 p-1">
          <Button
            type="button"
            size="sm"
            variant={ui.adminTab === "riders" ? "default" : "ghost"}
            className="gap-2"
            onClick={() => dispatchUi({ type: "set_admin_tab", adminTab: "riders" })}
          >
            <UserCircle2 className="h-4 w-4" />
            Repartidores
          </Button>
          <Button
            type="button"
            size="sm"
            variant={ui.adminTab === "businesses" ? "default" : "ghost"}
            className="gap-2"
            onClick={() => dispatchUi({ type: "set_admin_tab", adminTab: "businesses" })}
          >
            <Store className="h-4 w-4" />
            Comercios
          </Button>
        </div>
      )}

      {isAdmin && ui.adminTab === "riders" && (
        <Panel icon={UserCircle2} title="Pagos a repartidores">
          <div className="space-y-3">
            {isAdmin ? (
              <div className="flex flex-wrap gap-2">
                {[
                  ["all", "Todos"],
                  ["unpaid", "No pagados"],
                  ["paid", "Pagados"],
                ].map(([key, label]) => (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant={ui.riderFilter === key ? "default" : "outline"}
                    className="h-8 text-xs"
                    onClick={() =>
                      dispatchUi({
                        type: "set_rider_filter",
                        riderFilter: key as typeof ui.riderFilter,
                      })
                    }
                  >
                    {label}
                  </Button>
                ))}
              </div>
            ) : null}
            {filteredRiderLines.length === 0 ? (
              data.loadingDetail ? (
                <LiquidationsPanelSkeleton rows={3} />
              ) : (
                <EmptyLine text="Sin honorarios calculados para este periodo." />
              )
            ) : (
              filteredRiderLines.map((r) => {
                const payout = riderPayoutById.get(r.rider_id)
                const payment = riderPaymentById.get(r.rider_id)
                const state = payment?.status ?? "PENDING"
                const proofInputId = `rider-payout-proof-${r.rider_id}`
                return (
                  <div key={r.rider_id} className="rounded-lg border bg-background p-4 shadow-sm">
                    <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-start">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{r.rider_name}</p>
                        <p className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">{formatMoney(r.net_honorarium)}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {r.hours_billed} h · {r.slots_completed} turnos · bruto {formatMoney(r.gross_honorarium)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 md:justify-end">
                        <Badge variant={state === "PAID" ? "default" : "neutral"}>{statusLabel(state)}</Badge>
                        {payment?.paid_at ? (
                          <span className="text-xs text-muted-foreground">{formatDateTime(payment.paid_at)}</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2">
                        {isAdmin ? (
                          <>
                            <IconButton label="Copiar importe" icon={Clipboard} onClick={() => void copy("Importe", r.net_honorarium)} />
                            <IconButton label="Copiar CBU" icon={Landmark} onClick={() => void copy("CBU", payout?.payout_cbu)} disabled={!payout?.payout_cbu} />
                          </>
                        ) : null}
                        <WhatsAppContactButton
                          phone={payout?.phone}
                          message={`Hola ${r.rider_name}, te escribo por la liquidación en DeliveryPool.`}
                        />
                        <IconButton
                          label="Ver detalle"
                          icon={Eye}
                          onClick={() => dispatchUi({ type: "set_detail", detail: { kind: "rider", line: r, payout } })}
                        />
                        {hasUploadedProof(payment) ? (
                          <IconButton
                            label="Ver comprobante"
                            icon={Eye}
                            onClick={() => void viewRiderPayoutProof(r)}
                          />
                        ) : null}
                      </div>
                      {isAdmin && state !== "PAID" ? (
                        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                          <label
                            htmlFor={proofInputId}
                            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-xs font-medium shadow-sm hover:bg-muted"
                          >
                            <FileImage className="h-3.5 w-3.5" />
                            Adjuntar evidencia
                            <Input
                              id={proofInputId}
                              type="file"
                              accept="image/*,application/pdf"
                              className="hidden"
                              disabled={ui.busyRiderId === r.rider_id}
                              onChange={(e) => void uploadRiderPayoutProof(r, e.target.files?.[0])}
                            />
                          </label>
                          <Button
                            type="button"
                            size="sm"
                            className="h-9 text-xs"
                            disabled={ui.busyRiderId === r.rider_id}
                            onClick={() => void markRiderPaid(r)}
                          >
                            {ui.busyRiderId === r.rider_id ? "Registrando…" : "Ya pagué"}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </Panel>
      )}

      {(!isAdmin || ui.adminTab === "businesses") && (
        <Panel
          icon={Store}
          title={isAdmin ? "Costo del servicio por comercio" : "Mi costo semanal del servicio"}
          description="Honorarios de motos repartidos entre comercios del pool. No incluye efectivo (ver Compensacion diaria)."
        >
          <div className="space-y-3">
            {businessCostLines.length === 0 ? (
              data.loadingDetail ? (
                <LiquidationsPanelSkeleton rows={2} />
              ) : (
                <EmptyLine text="Sin costo de servicio calculado para este periodo." />
              )
            ) : (
              businessCostLines.map((line) => {
                const servicePayment = businessServicePaymentById.get(line.business_id)
                const payStatus = servicePayment?.status ?? "PENDING"
                const canDeclare = !isAdmin && isPaymentActionRequired(payStatus)
                const canUpload =
                  !isAdmin &&
                  (isPaymentActionRequired(payStatus) || isPaymentAwaitingReview(payStatus))
                const adminCanApprove =
                  isAdmin &&
                  (payStatus === "PENDING" || payStatus === "PROOF_SUBMITTED")
                const adminCanReject = isAdmin && payStatus === "PROOF_SUBMITTED"
                return (
                  <PaymentObligationCard
                    key={line.business_id}
                    title={line.business_name}
                    subtitle={
                      isAdmin
                        ? adminInboundSubtitle(payStatus)
                        : payerSubtitle(payStatus).replace(
                            "Transferí al administrador",
                            "Pagá al administrador (servicio semanal)",
                          )
                    }
                    amount={line.total_cost}
                    status={payStatus}
                    rejectionReason={servicePayment?.rejection_reason}
                    busy={ui.busyBusinessId === line.business_id}
                    extraBadges={weeklyBadge}
                    canDeclarePaid={canDeclare}
                    canUploadProof={canUpload}
                    proof={servicePayment}
                    adminCanApprove={adminCanApprove}
                    adminCanReject={adminCanReject}
                    onDeclarePaid={() => void submitBusinessServicePayment(line.business_id)}
                    onUploadProof={(file) => void uploadBusinessServiceProof(line.business_id, file)}
                    onViewProof={() => void viewBusinessServiceProof(line)}
                    onCopyAmount={() => void copy("Importe", line.total_cost)}
                    onCopyCbu={
                      !isAdmin
                        ? () =>
                            void copy("CBU", data.payoutInfo?.admin_payout_alias ?? data.payoutInfo?.admin_payout_cbu)
                        : undefined
                    }
                    copyCbuDisabled={!data.payoutInfo?.admin_payout_cbu && !data.payoutInfo?.admin_payout_alias}
                    onViewDetail={() => dispatchUi({ type: "set_detail", detail: { kind: "business-service", line } })}
                    onApprove={() => void reviewBusinessServicePayment(line.business_id, true)}
                    onReject={() => dispatchUi({ type: "open_reject_business", businessId: line.business_id })}
                  />
                )
              })
            )}
          </div>
        </Panel>
      )}

        </div>
        )
      ) : (
        <Panel
          icon={Banknote}
          title={isAdmin ? "Compensacion diaria de efectivo" : "Mi compensacion de hoy"}
          description="Efectivo cobrado y rendido entre comercios. Acá subis comprobantes y ves el detalle del calculo."
        >
          {isAdmin ? (
            <PoolDailyCashCompensationSection
              poolId={pool.id}
              authFetch={authFetch}
              onMessage={(message) => {
                dispatchUi({ type: "set_copy_hint", copyHint: message })
                window.setTimeout(() => dispatchUi({ type: "set_copy_hint", copyHint: null }), 1800)
              }}
            />
          ) : (
            <DailyCashCompensationBusinessPanel
              poolId={pool.id}
              myBusinessIds={pool.myBusinessIds}
              authFetch={authFetch}
              onMessage={(message) => {
                dispatchUi({ type: "set_copy_hint", copyHint: message })
                window.setTimeout(() => dispatchUi({ type: "set_copy_hint", copyHint: null }), 1800)
              }}
            />
          )}
        </Panel>
      )}

      <DetailDialog
        detail={ui.detail}
        isAdmin={isAdmin}
        onOpenChange={(open) => !open && dispatchUi({ type: "set_detail", detail: null })}
      />
      <ProofPreviewDialog
        open={proofPreview.open}
        preview={proofPreview.preview}
        loading={proofPreview.loading}
        error={proofPreview.error}
        onOpenChange={proofPreview.onOpenChange}
      />

      <Dialog
        open={ui.rejectBusinessId != null}
        onOpenChange={(open) => !open && dispatchUi({ type: "clear_reject_business" })}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rechazar comprobante</DialogTitle>
            <DialogDescription>Indicá el motivo para que el comercio pueda volver a subir el pago.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="reject-reason">Motivo</Label>
            <Input
              id="reject-reason"
              value={ui.rejectReason}
              onChange={(e) => dispatchUi({ type: "set_reject_reason", rejectReason: e.target.value })}
              placeholder="Ej: importe incorrecto, CBU distinto..."
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => dispatchUi({ type: "clear_reject_business" })}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={ui.rejectBusinessId == null || ui.busyBusinessId != null}
                onClick={() =>
                  ui.rejectBusinessId != null &&
                  void reviewBusinessServicePayment(ui.rejectBusinessId, false, ui.rejectReason || "Rechazado")
                }
              >
                Rechazar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function useBusinessServicePaymentActions({
  data,
  dispatchData,
  dispatchUi,
  authFetch,
  loadLiquidationDetail,
  proofPreview,
}: {
  data: LiquidationsDashboardDataState
  dispatchData: Dispatch<LiquidationsDashboardDataAction>
  dispatchUi: Dispatch<LiquidationsDashboardUiAction>
  authFetch: AuthFetch
  loadLiquidationDetail: () => Promise<void>
  proofPreview: ReturnType<typeof useProofPreview>
}) {
  const showHint = (copyHint: string) => {
    dispatchUi({ type: "set_copy_hint", copyHint })
    window.setTimeout(() => dispatchUi({ type: "set_copy_hint", copyHint: null }), 1800)
  }

  const submitBusinessServicePayment = async (businessId: number) => {
    if (data.selectedLiquidationId == null) return
    dispatchUi({ type: "set_busy_business_id", busyBusinessId: businessId })
    dispatchData({ type: "set_error", error: null })
    try {
      const res = await authFetch(
        `/api/liquidations/${data.selectedLiquidationId}/business-service-payments/${businessId}/submit`,
        { method: "POST" },
      )
      if (!res.ok) throw new Error(await res.text())
      showHint("Pago declarado - en revisión")
      await loadLiquidationDetail()
    } catch (e) {
      dispatchData({ type: "set_error", error: e instanceof Error ? e.message : "No se pudo declarar el pago" })
    } finally {
      dispatchUi({ type: "set_busy_business_id", busyBusinessId: null })
    }
  }

  const uploadBusinessServiceProof = async (businessId: number, file: File | null | undefined) => {
    if (data.selectedLiquidationId == null || !file) return
    dispatchUi({ type: "set_busy_business_id", busyBusinessId: businessId })
    dispatchData({ type: "set_error", error: null })
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await authFetch(
        `/api/liquidations/${data.selectedLiquidationId}/business-service-payments/${businessId}/proof`,
        { method: "POST", body: form },
      )
      if (!res.ok) throw new Error(await res.text())
      showHint("Evidencia adjuntada")
      await loadLiquidationDetail()
    } catch (e) {
      dispatchData({ type: "set_error", error: e instanceof Error ? e.message : "No se pudo subir el comprobante" })
    } finally {
      dispatchUi({ type: "set_busy_business_id", busyBusinessId: null })
    }
  }

  const reviewBusinessServicePayment = async (businessId: number, approved: boolean, reason?: string) => {
    if (data.selectedLiquidationId == null) return
    dispatchUi({ type: "set_busy_business_id", busyBusinessId: businessId })
    dispatchData({ type: "set_error", error: null })
    try {
      const res = await authFetch(
        `/api/liquidations/${data.selectedLiquidationId}/business-service-payments/${businessId}/review`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ approved, reason: reason ?? null }),
        },
      )
      if (!res.ok) throw new Error(await res.text())
      dispatchUi({ type: "clear_reject_business" })
      showHint(approved ? "Pago confirmado" : "Pago rechazado")
      await loadLiquidationDetail()
    } catch (e) {
      dispatchData({ type: "set_error", error: e instanceof Error ? e.message : "No se pudo revisar el comprobante" })
    } finally {
      dispatchUi({ type: "set_busy_business_id", busyBusinessId: null })
    }
  }

  const viewBusinessServiceProof = async (line: BusinessCostLine) => {
    if (data.selectedLiquidationId == null) return
    try {
      await proofPreview.openProof(
        () =>
          authFetch(
            `/api/liquidations/${data.selectedLiquidationId}/business-service-payments/${line.business_id}/proof`,
          ),
        "Comprobante de pago",
        line.business_name,
      )
    } catch (e) {
      dispatchData({ type: "set_error", error: e instanceof Error ? e.message : "No se pudo abrir el comprobante" })
    }
  }

  return {
    submitBusinessServicePayment,
    uploadBusinessServiceProof,
    reviewBusinessServicePayment,
    viewBusinessServiceProof,
  }
}

function AuditMetric({ label, value }: { label: string; value: string }) {
  return (
    <Card className="rounded-lg border bg-card p-3 shadow-sm">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums">{value}</p>
    </Card>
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
  description,
  children,
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <Card className="overflow-hidden rounded-lg border bg-card shadow-sm">
      <div className="flex items-center gap-2 border-b bg-muted/25 px-4 py-3">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <div>
          <h2 className="font-semibold">{title}</h2>
          {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
        </div>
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

function LiquidationsLoadingPanel({ message }: { message: string }) {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 border-dashed p-12 text-center" role="status" aria-live="polite">
      <Spinner className="h-8 w-8 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">{message}</p>
    </Card>
  )
}

function MetricSkeleton() {
  return (
    <Card className="rounded-lg border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-md" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-6 w-32" />
        </div>
      </div>
    </Card>
  )
}

function LiquidationsPanelSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="rounded-lg border bg-background p-4 shadow-sm">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-3 h-8 w-28" />
          <Skeleton className="mt-2 h-3 w-56" />
        </div>
      ))}
    </div>
  )
}

function BusinessServiceDetail({ line }: { line: BusinessCostLine }) {
  return (
    <div className="space-y-4">
      <DetailHeader
        title={line.business_name}
        subtitle={`Costo del servicio: ${formatMoney(line.total_cost)}`}
        badges={[`${line.deliveries_count} entregas`, "Liquidacion semanal"]}
      />
      <SettlementAccount
        title="Reparto del costo del pool"
        rows={[
          { label: "Parte igualitaria", amount: line.equal_share, sign: "plus" },
          { label: "Parte por entregas", amount: line.dynamic_share, sign: "plus" },
        ]}
        totalLabel="Total a pagar"
        totalAmount={line.total_cost}
      />
      <p className="text-sm text-muted-foreground">
        Este monto cubre las horas de motos del pool en la semana. El efectivo cobrado por pedidos se compensa por separado en la pestaña Compensacion diaria.
      </p>
    </div>
  )
}
function DetailDialog({
  detail,
  isAdmin,
  onOpenChange,
}: {
  detail: DetailTarget
  isAdmin: boolean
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
            <DetailHeader
              title={detail.line.rider_name}
              subtitle={`Neto a cobrar: ${formatMoney(detail.line.net_honorarium)}`}
              badges={[
                `${detail.line.hours_billed} h facturadas`,
                `${detail.line.slots_completed} turnos`,
              ]}
            />
            <SettlementAccount
              title="Calculo del honorario"
              rows={[
                { label: "Bruto por horas", amount: detail.line.gross_honorarium, sign: "plus" },
                { label: "Penalizaciones", amount: detail.line.penalties_total, sign: "minus" },
                { label: "Bonificaciones", amount: detail.line.bonuses_total, sign: "plus" },
                { label: "Compensacion por efectivo", amount: detail.line.cash_compensation, sign: "minus" },
              ]}
              totalLabel="Neto a cobrar"
              totalAmount={detail.line.net_honorarium}
            />
            <DetailGrid
              rows={[
                ["CBU", detail.payout?.payout_cbu ?? "No informado"],
                ["Alias", detail.payout?.payout_alias ?? "No informado"],
              ]}
            />
            {detail.payout?.phone ? (
              <div className="flex justify-end">
                <WhatsAppContactButton
                  phone={detail.payout.phone}
                  message={`Hola ${detail.line.rider_name}, te escribo por la liquidación en DeliveryPool.`}
                />
              </div>
            ) : null}
          </div>
        ) : null}
        {detail?.kind === "business-service" ? (
          <BusinessServiceDetail line={detail.line} />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function DetailHeader({
  title,
  subtitle,
  badges,
}: {
  title: string
  subtitle: string
  badges?: string[]
}) {
  return (
    <div className="rounded-lg border bg-muted/25 p-4">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      {badges && badges.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {badges.map((badge) => (
            <Badge key={badge} variant="neutral">
              {badge}
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  )
}

type AccountRow = {
  label: string
  amount: number
  sign: "plus" | "minus" | "info"
}

function SettlementAccount({
  title,
  rows,
  totalLabel,
  totalAmount,
}: {
  title: string
  rows: AccountRow[]
  totalLabel: string
  totalAmount: number
}) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="border-b bg-muted/20 px-4 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      </div>
      <div className="divide-y">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
            <span className="text-muted-foreground">{row.label}</span>
            <span className="font-medium tabular-nums">
              {row.sign === "plus" ? "+" : row.sign === "minus" ? "−" : ""}
              {formatMoney(row.amount)}
            </span>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 bg-muted/15 px-4 py-3">
          <span className="font-semibold">{totalLabel}</span>
          <span className="text-lg font-black tabular-nums">{formatMoney(totalAmount)}</span>
        </div>
      </div>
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
