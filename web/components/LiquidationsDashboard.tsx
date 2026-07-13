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
} from "@/lib/liquidations-preferences"
import { hasUploadedProof } from "@/lib/payment-proof"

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

type RiderPayLine = {
  rider_id: number
  rider_name: string
  hours_billed: number
  gross_honorarium: number
  penalties_total: number
  bonuses_total: number
  cash_compensation: number
  net_honorarium: number
  slots_completed: number
}

type BusinessCostLine = {
  business_id: number
  business_name: string
  deliveries_count: number
  equal_share: number
  dynamic_share: number
  platform_fee?: number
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

type RiderPayPreview = {
  preview: boolean
  fleet_total_cost?: number
  platform_fee_period?: number
  pool_total_cost: number
  reconciliation_ok: boolean
  riders: RiderPayLine[]
  businesses: BusinessCostLine[]
  adjustments: AdjustmentLine[]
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
    phone?: string | null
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

type RiderPayout = {
  id: number | null
  liquidation_id: number
  rider_id: number
  rider_name: string
  amount: number
  status: "PENDING" | "PAID"
  paid_at: string | null
  paid_by_auth_user_id: string | null
  has_proof?: boolean
  proof_uploaded_at?: string | null
}

type BusinessServicePayment = {
  id: number | null
  liquidation_id: number
  business_id: number
  business_name: string
  amount: number
  status: "PENDING" | "PROOF_SUBMITTED" | "APPROVED" | "REJECTED" | "PAID" | string
  has_proof: boolean
  proof_uploaded_at: string | null
  reviewed_at: string | null
  rejection_reason: string | null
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
  | { kind: "rider"; line: RiderPayLine; payout?: PoolPayoutInfo["rider_payouts"][number] }
  | { kind: "business-service"; line: BusinessCostLine }
  | null

type MainSection = "weekly" | "daily"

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

function mergeRiderPayouts(previous: RiderPayout[], incoming: RiderPayout[]) {
  const rows = new Map<number, RiderPayout>()
  for (const payout of incoming) rows.set(payout.rider_id, payout)

  for (const payout of previous) {
    const next = rows.get(payout.rider_id)
    if (payout.status === "PAID" && (!next || next.status !== "PAID")) {
      rows.set(payout.rider_id, payout)
    }
  }

  return Array.from(rows.values())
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
  const [honorarios, setHonorarios] = useState<RiderPayPreview | null>(null)
  const [summary, setSummary] = useState<LiquidationSummary | null>(null)
  const [payoutInfo, setPayoutInfo] = useState<PoolPayoutInfo | null>(null)
  const [riderPayouts, setRiderPayouts] = useState<RiderPayout[]>([])
  const [businessServicePayments, setBusinessServicePayments] = useState<BusinessServicePayment[]>([])
  const [detail, setDetail] = useState<DetailTarget>(null)
  const proofPreview = useProofPreview()
  const [busyRiderId, setBusyRiderId] = useState<number | null>(null)
  const [busyBusinessId, setBusyBusinessId] = useState<number | null>(null)
  const [rejectBusinessId, setRejectBusinessId] = useState<number | null>(null)
  const [rejectReason, setRejectReason] = useState("")
  const [liquidationPendingIds, setLiquidationPendingIds] = useState<Set<number>>(new Set())
  const [copyHint, setCopyHint] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mainSection, setMainSection] = useState<MainSection>(() => getStoredMainSection())
  const [adminTab, setAdminTab] = useState<"riders" | "businesses">("riders")
  const [riderFilter, setRiderFilter] = useState<"all" | "paid" | "unpaid">("all")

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
      const storedId = getStoredWeeklyLiquidationId(pool.id)
      setSelectedLiquidationId((prev) => {
        if (storedId != null && rows.some((l) => l.id === storedId)) return storedId
        if (prev && rows.some((l) => l.id === prev)) return prev
        return rows.find((l) => l.status === "OPEN")?.id ?? rows[0]?.id ?? null
      })
    } else {
      setError(await liqsRes.text())
    }
    if (payoutRes.ok) setPayoutInfo(await payoutRes.json())
  }, [authFetch, pool])

  const loadLiquidationDetail = useCallback(async () => {
    if (!pool || selectedLiquidationId == null || mainSection !== "weekly") return
    const requests: Promise<Response>[] = [
      authFetch(`/api/liquidations/${selectedLiquidationId}/rider-pay`),
      authFetch(`/api/liquidations/${selectedLiquidationId}/summary`),
      authFetch(`/api/liquidations/${selectedLiquidationId}/business-service-payments`),
    ]
    if (isAdmin) {
      requests.push(authFetch(`/api/liquidations/${selectedLiquidationId}/rider-payouts`))
    }
    const results = await Promise.all(requests)
    const hRes = results[0]
    const sRes = results[1]
    const bspRes = results[2]
    const pRes = isAdmin ? results[3] : null
    if (hRes.ok) setHonorarios(await hRes.json())
    if (sRes.ok) setSummary(await sRes.json())
    if (bspRes.ok) {
      const payments: BusinessServicePayment[] = await bspRes.json()
      setBusinessServicePayments(payments)
      if (selectedLiquidationId != null) {
        const pending = payments.some((p) => {
          if (isAdmin) return p.status === "PROOF_SUBMITTED"
          return (
            pool.myBusinessIds.includes(p.business_id) &&
            (p.status === "PENDING" || p.status === "REJECTED")
          )
        })
        setLiquidationPendingIds((prev) => {
          const next = new Set(prev)
          if (pending) next.add(selectedLiquidationId)
          else next.delete(selectedLiquidationId)
          return next
        })
      }
    }
    if (isAdmin && pRes?.ok) {
      setRiderPayouts(await pRes.json())
    } else if (isAdmin && pRes && !pRes.ok) {
      setError(await pRes.text())
      setRiderPayouts([])
    } else if (!isAdmin) {
      setRiderPayouts([])
    }
  }, [authFetch, isAdmin, mainSection, pool, selectedLiquidationId])

  useEffect(() => {
    void loadPoolData()
  }, [loadPoolData])

  useEffect(() => {
    if (mainSection === "weekly") void loadLiquidationDetail()
  }, [loadLiquidationDetail, mainSection])

  const riderLines = useMemo(() => {
    if (!honorarios) return []
    if (role === "rider" && riderId != null) return honorarios.riders.filter((r) => r.rider_id === riderId)
    return honorarios.riders
  }, [honorarios, riderId, role])

  const riderPaymentById = useMemo(() => {
    const map = new Map<number, RiderPayout>()
    for (const payout of riderPayouts) map.set(payout.rider_id, payout)
    return map
  }, [riderPayouts])

  const filteredRiderLines = useMemo(() => {
    if (riderFilter === "paid") {
      return riderLines.filter((r) => riderPaymentById.get(r.rider_id)?.status === "PAID")
    }
    if (riderFilter === "unpaid") {
      return riderLines.filter((r) => riderPaymentById.get(r.rider_id)?.status !== "PAID")
    }
    return riderLines
  }, [riderFilter, riderLines, riderPaymentById])

  const businessCostLines = useMemo(() => {
    if (!honorarios || !pool) return []
    if (isAdmin) return honorarios.businesses
    return honorarios.businesses.filter((b) => pool.myBusinessIds.includes(b.business_id))
  }, [honorarios, isAdmin, pool])

  const weeklyAudit = useMemo(() => {
    if (!honorarios || isAdmin) return null
    const poolDeliveries = honorarios.businesses.reduce((acc, b) => acc + (b.deliveries_count ?? 0), 0)
    const myDeliveries = businessCostLines.reduce((acc, b) => acc + (b.deliveries_count ?? 0), 0)
    const poolHours = honorarios.riders.reduce((acc, r) => acc + Number(r.hours_billed ?? 0), 0)
    const myLine = businessCostLines[0]
    return {
      poolDeliveries,
      myDeliveries,
      poolHours,
      poolTotalCost: honorarios.pool_total_cost,
      equalShareRatio: honorarios.equal_share_ratio,
      myEqualShare: myLine?.equal_share ?? 0,
      myDynamicShare: myLine?.dynamic_share ?? 0,
      deliveredCount: summary?.delivered_count ?? poolDeliveries,
    }
  }, [businessCostLines, honorarios, isAdmin, summary])

  const businessServicePaymentById = useMemo(() => {
    const map = new Map<number, BusinessServicePayment>()
    for (const payment of businessServicePayments) map.set(payment.business_id, payment)
    return map
  }, [businessServicePayments])

  const riderPayoutById = useMemo(() => {
    const map = new Map<number, PoolPayoutInfo["rider_payouts"][number]>()
    for (const payout of payoutInfo?.rider_payouts ?? []) map.set(payout.rider_id, payout)
    return map
  }, [payoutInfo])

  const copy = async (label: string, value: string | number | null | undefined) => {
    const text = copyable(value)
    if (!text) return
    await navigator.clipboard.writeText(text)
    setCopyHint(`${label} copiado`)
    window.setTimeout(() => setCopyHint(null), 1600)
  }

  const markRiderPaid = async (r: RiderPayLine) => {
    if (selectedLiquidationId == null) return
    setBusyRiderId(r.rider_id)
    setError(null)
    try {
      const res = await authFetch(
        `/api/liquidations/${selectedLiquidationId}/rider-payouts/${r.rider_id}/mark-paid`,
        { method: "POST" },
      )
      if (!res.ok) throw new Error(await res.text())
      const saved: RiderPayout = await res.json()
      setRiderPayouts((prev) => mergeRiderPayouts(prev, [saved]))
      setCopyHint(`Pago registrado para ${r.rider_name}`)
      window.setTimeout(() => setCopyHint(null), 1800)
      await loadLiquidationDetail()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo registrar el pago")
    } finally {
      setBusyRiderId(null)
    }
  }

  const uploadRiderPayoutProof = async (r: RiderPayLine, file: File | null | undefined) => {
    if (selectedLiquidationId == null || !file) return
    setBusyRiderId(r.rider_id)
    setError(null)
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await authFetch(
        `/api/liquidations/${selectedLiquidationId}/rider-payouts/${r.rider_id}/proof`,
        { method: "POST", body: form },
      )
      if (!res.ok) throw new Error(await res.text())
      const saved: RiderPayout = await res.json()
      setRiderPayouts((prev) => mergeRiderPayouts(prev, [saved]))
      setCopyHint(`Comprobante registrado para ${r.rider_name}`)
      window.setTimeout(() => setCopyHint(null), 1800)
      await loadLiquidationDetail()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir el comprobante")
    } finally {
      setBusyRiderId(null)
    }
  }

  const viewRiderPayoutProof = async (r: RiderPayLine) => {
    if (selectedLiquidationId == null) return
    try {
      await proofPreview.openProof(
        () =>
          authFetch(
            `/api/liquidations/${selectedLiquidationId}/rider-payouts/${r.rider_id}/proof`,
          ),
        "Comprobante de pago",
        r.rider_name,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo abrir el comprobante")
    }
  }

  const submitBusinessServicePayment = async (businessId: number) => {
    if (selectedLiquidationId == null) return
    setBusyBusinessId(businessId)
    setError(null)
    try {
      const res = await authFetch(
        `/api/liquidations/${selectedLiquidationId}/business-service-payments/${businessId}/submit`,
        { method: "POST" },
      )
      if (!res.ok) throw new Error(await res.text())
      setCopyHint("Pago declarado — en revisión")
      window.setTimeout(() => setCopyHint(null), 1800)
      await loadLiquidationDetail()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo declarar el pago")
    } finally {
      setBusyBusinessId(null)
    }
  }

  const uploadBusinessServiceProof = async (businessId: number, file: File | null | undefined) => {
    if (selectedLiquidationId == null || !file) return
    setBusyBusinessId(businessId)
    setError(null)
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await authFetch(
        `/api/liquidations/${selectedLiquidationId}/business-service-payments/${businessId}/proof`,
        { method: "POST", body: form },
      )
      if (!res.ok) throw new Error(await res.text())
      setCopyHint("Evidencia adjuntada")
      window.setTimeout(() => setCopyHint(null), 1800)
      await loadLiquidationDetail()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir el comprobante")
    } finally {
      setBusyBusinessId(null)
    }
  }

  const reviewBusinessServicePayment = async (businessId: number, approved: boolean, reason?: string) => {
    if (selectedLiquidationId == null) return
    setBusyBusinessId(businessId)
    setError(null)
    try {
      const res = await authFetch(
        `/api/liquidations/${selectedLiquidationId}/business-service-payments/${businessId}/review`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ approved, reason: reason ?? null }),
        },
      )
      if (!res.ok) throw new Error(await res.text())
      setRejectBusinessId(null)
      setRejectReason("")
      setCopyHint(approved ? "Pago confirmado" : "Pago rechazado")
      window.setTimeout(() => setCopyHint(null), 1800)
      await loadLiquidationDetail()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo revisar el comprobante")
    } finally {
      setBusyBusinessId(null)
    }
  }

  const viewBusinessServiceProof = async (line: BusinessCostLine) => {
    if (selectedLiquidationId == null) return
    try {
      await proofPreview.openProof(
        () =>
          authFetch(
            `/api/liquidations/${selectedLiquidationId}/business-service-payments/${line.business_id}/proof`,
          ),
        "Comprobante de pago",
        line.business_name,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo abrir el comprobante")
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
              {mainSection === "weekly"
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
            {mainSection === "weekly" ? (
              <div className="space-y-1.5">
                <Label className="text-xs">Periodo semanal</Label>
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={selectedLiquidationId ?? ""}
                  onChange={(e) => {
                    const id = Number(e.target.value)
                    setSelectedLiquidationId(id)
                    if (pool) setStoredWeeklyLiquidationId(pool.id, id)
                  }}
                >
                  {liquidations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {liquidationPendingIds.has(l.id) ? "● " : ""}
                      {periodLabel(l)} · {statusLabel(l.status)}
                      {liquidationPendingIds.has(l.id) ? " · pendiente" : ""}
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
          variant={mainSection === "weekly" ? "default" : "ghost"}
          className="gap-2"
          onClick={() => {
            setMainSection("weekly")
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
            variant={mainSection === "daily" ? "default" : "ghost"}
            className="gap-2"
            onClick={() => {
              setMainSection("daily")
              setStoredMainSection("daily")
            }}
          >
            <Banknote className="h-4 w-4" />
            Compensacion diaria
          </Button>
        ) : null}
      </div>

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

      {mainSection === "weekly" ? (
        <>
      <div className={`grid gap-3 ${isAdmin ? "md:grid-cols-2" : "md:grid-cols-1"}`}>
        {isAdmin ? <Metric icon={UserCircle2} label="A motos" value={formatMoney(totalRiders)} /> : null}
        <Metric
          icon={Store}
          label={isAdmin ? "Costo comercios" : "Mi costo semanal"}
          value={formatMoney(isAdmin ? totalBusinessCosts : myWeeklyCost)}
        />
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
            {honorarios?.preview ? " · preview en vivo" : ""}
          </span>
          <span className="text-muted-foreground">
            {summary ? `${summary.delivered_count} entregas en el periodo` : ""}
          </span>
        </div>
      )}

      {isAdmin && (
        <div className="flex flex-wrap gap-2 rounded-lg border bg-muted/20 p-1">
          <Button
            type="button"
            size="sm"
            variant={adminTab === "riders" ? "default" : "ghost"}
            className="gap-2"
            onClick={() => setAdminTab("riders")}
          >
            <UserCircle2 className="h-4 w-4" />
            Repartidores
          </Button>
          <Button
            type="button"
            size="sm"
            variant={adminTab === "businesses" ? "default" : "ghost"}
            className="gap-2"
            onClick={() => setAdminTab("businesses")}
          >
            <Store className="h-4 w-4" />
            Comercios
          </Button>
        </div>
      )}

      {isAdmin && adminTab === "riders" && (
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
                    variant={riderFilter === key ? "default" : "outline"}
                    className="h-8 text-xs"
                    onClick={() => setRiderFilter(key as typeof riderFilter)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            ) : null}
            {filteredRiderLines.length === 0 ? (
              <EmptyLine text="Sin honorarios calculados para este periodo." />
            ) : (
              filteredRiderLines.map((r) => {
                const payout = riderPayoutById.get(r.rider_id)
                const payment = riderPaymentById.get(r.rider_id)
                const state = payment?.status ?? "PENDING"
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
                          onClick={() => setDetail({ kind: "rider", line: r, payout })}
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
                          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-xs font-medium shadow-sm hover:bg-muted">
                            <FileImage className="h-3.5 w-3.5" />
                            Adjuntar evidencia
                            <Input
                              type="file"
                              accept="image/*,application/pdf"
                              className="hidden"
                              disabled={busyRiderId === r.rider_id}
                              onChange={(e) => void uploadRiderPayoutProof(r, e.target.files?.[0])}
                            />
                          </label>
                          <Button
                            type="button"
                            size="sm"
                            className="h-9 text-xs"
                            disabled={busyRiderId === r.rider_id}
                            onClick={() => void markRiderPaid(r)}
                          >
                            {busyRiderId === r.rider_id ? "Registrando…" : "Ya pagué"}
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

      {(!isAdmin || adminTab === "businesses") && (
        <Panel
          icon={Store}
          title={isAdmin ? "Costo del servicio por comercio" : "Mi costo semanal del servicio"}
          description="Honorarios de motos repartidos entre comercios del pool. No incluye efectivo (ver Compensacion diaria)."
        >
          <div className="space-y-3">
            {businessCostLines.length === 0 ? (
              <EmptyLine text="Sin costo de servicio calculado para este periodo." />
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
                    busy={busyBusinessId === line.business_id}
                    extraBadges={<Badge variant="neutral">Semanal</Badge>}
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
                            void copy("CBU", payoutInfo?.admin_payout_alias ?? payoutInfo?.admin_payout_cbu)
                        : undefined
                    }
                    copyCbuDisabled={!payoutInfo?.admin_payout_cbu && !payoutInfo?.admin_payout_alias}
                    onViewDetail={() => setDetail({ kind: "business-service", line })}
                    onApprove={() => void reviewBusinessServicePayment(line.business_id, true)}
                    onReject={() => setRejectBusinessId(line.business_id)}
                  />
                )
              })
            )}
          </div>
        </Panel>
      )}

        </>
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
                setCopyHint(message)
                window.setTimeout(() => setCopyHint(null), 1800)
              }}
            />
          ) : (
            <DailyCashCompensationBusinessPanel
              poolId={pool.id}
              myBusinessIds={pool.myBusinessIds}
              authFetch={authFetch}
              onMessage={(message) => {
                setCopyHint(message)
                window.setTimeout(() => setCopyHint(null), 1800)
              }}
            />
          )}
        </Panel>
      )}

      <DetailDialog detail={detail} isAdmin={isAdmin} onOpenChange={(open) => !open && setDetail(null)} />
      <ProofPreviewDialog
        open={proofPreview.open}
        preview={proofPreview.preview}
        loading={proofPreview.loading}
        error={proofPreview.error}
        onOpenChange={proofPreview.onOpenChange}
      />

      <Dialog open={rejectBusinessId != null} onOpenChange={(open) => !open && setRejectBusinessId(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rechazar comprobante</DialogTitle>
            <DialogDescription>Indicá el motivo para que el comercio pueda volver a subir el pago.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="reject-reason">Motivo</Label>
            <Input
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ej: importe incorrecto, CBU distinto..."
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRejectBusinessId(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={rejectBusinessId == null || busyBusinessId != null}
                onClick={() =>
                  rejectBusinessId != null &&
                  void reviewBusinessServicePayment(rejectBusinessId, false, rejectReason || "Rechazado")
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
          { label: "Parte igualitaria (flota)", amount: line.equal_share, sign: "plus" },
          { label: "Parte por entregas", amount: line.dynamic_share, sign: "plus" },
          ...(line.platform_fee && line.platform_fee > 0
            ? [{ label: "Costo operativo plataforma", amount: line.platform_fee, sign: "plus" as const }]
            : []),
        ]}
        totalLabel="Total a pagar"
        totalAmount={line.total_cost}
      />
      <p className="text-sm text-muted-foreground">
        Este monto cubre las horas de motos del pool y, si aplica, la participación en costos operativos de la plataforma. El efectivo cobrado por pedidos se compensa por separado en la pestaña Compensacion diaria.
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
