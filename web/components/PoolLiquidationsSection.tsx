"use client"

import { useCallback, useEffect, useMemo, useReducer } from "react"
import { apiFetch } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Receipt, AlertTriangle, Copy, Banknote } from "lucide-react"
import {
  initialPoolLiquidationsDataState,
  initialPoolLiquidationsUiState,
  poolLiquidationsDataReducer,
  poolLiquidationsUiReducer,
  type PoolLiquidationRow,
  type PoolLiquidationSummary,
  type PoolRiderPayPreview,
  type PoolCashBalancePreview,
  type PoolLiquidationTab,
} from "@/components/pool-liquidations-section-state"

type LiquidationRow = PoolLiquidationRow
type LiquidationSummary = PoolLiquidationSummary
type RiderPayPreview = PoolRiderPayPreview
type CashBalancePreview = PoolCashBalancePreview
type LiquidationTab = PoolLiquidationTab

type Props = {
  poolId: number
  isAdmin: boolean
  myBusinessIds: number[]
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  /** Crear períodos manualmente (por defecto deshabilitado; el sistema los genera solo). */
  allowPeriodManagement?: boolean
  /** Ajustes manuales de honorario (solo pantalla de administración). */
  allowManualAdjustments?: boolean
  /** Cerrar período manualmente (deshabilitado: cierre automático). */
  allowCloseLiquidation?: boolean
}

function formatMoney(n: number | undefined): string {
  if (n == null || Number.isNaN(n)) return "—"
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(n)
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })
}

function formatPeriodRange(start: string, end: string): string {
  const from = new Date(start).toLocaleDateString("es-AR", { day: "numeric", month: "short" })
  const to = new Date(end).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" })
  return `${from} – ${to}`
}

function liquidationStatusLabel(status: string): string {
  if (status === "OPEN") return "En curso"
  if (status === "CLOSED") return "Cerrada"
  return status
}

function adjustmentTypeLabel(type: string): string {
  if (type === "PENALTY") return "Penalización"
  if (type === "BONUS") return "Bonificación"
  return type
}

function cashActionLabel(line: PoolCashBalancePreview["lines"][number]): string {
  const amount = Math.abs(line.net_balance)
  if (line.action === "RECEIVE_FROM_ADMIN") {
    return `Te corresponde recibir ${formatMoney(amount)} del administrador del pool (efectivo cobrado en tus pedidos y rendido en otro local).`
  }
  if (line.action === "PAY_TO_ADMIN") {
    return `Debes transferir ${formatMoney(amount)} al administrador del pool (recibiste efectivo de pedidos de otros comercios).`
  }
  return "Sin compensación pendiente en este período."
}

export default function PoolLiquidationsSection({
  poolId,
  isAdmin,
  myBusinessIds,
  authFetch,
  allowPeriodManagement = false,
  allowManualAdjustments = false,
  allowCloseLiquidation = false,
}: Props) {
  const [data, dispatchData] = useReducer(poolLiquidationsDataReducer, initialPoolLiquidationsDataState)
  const [ui, dispatchUi] = useReducer(poolLiquidationsUiReducer, initialPoolLiquidationsUiState)

  const loadList = useCallback(async () => {
    const res = await authFetch(`/api/liquidations/pool/${poolId}`)
    if (res.ok) {
      const rows: LiquidationRow[] = await res.json()
      let nextSelectedId: number | null = null
      if (rows.length > 0) {
        const prev = data.selectedId
        if (prev != null && rows.some((l) => l.id === prev)) nextSelectedId = prev
        else nextSelectedId = rows.find((l) => l.status === "OPEN")?.id ?? rows[0].id
      }
      dispatchData({ type: "set_liquidations", liquidations: rows, selectedId: nextSelectedId })
    }
  }, [authFetch, data.selectedId, poolId])

  const loadDetail = useCallback(
    async (id: number) => {
      const cashPath = isAdmin
        ? `/api/liquidations/${id}/cash-balances/matrix`
        : `/api/liquidations/${id}/cash-balances`
      const [hRes, sRes, cRes] = await Promise.all([
        authFetch(`/api/liquidations/${id}/rider-pay`),
        authFetch(`/api/liquidations/${id}/summary`),
        authFetch(cashPath),
      ])
      let honorarios: RiderPayPreview | null = null
      let summary: LiquidationSummary | null = null
      let cashBalances: CashBalancePreview | null = null
      if (hRes.ok) honorarios = await hRes.json()
      if (sRes.ok) summary = await sRes.json()
      if (cRes.ok) cashBalances = await cRes.json()
      dispatchData({
        type: "set_detail",
        honorarios,
        summary,
        cashBalances,
      })
    },
    [authFetch, isAdmin],
  )

  useEffect(() => {
    void authFetch(`/api/pools/${poolId}/payout-info`)
      .then(async (res) => {
        if (res.ok) {
          const payout = await res.json()
          dispatchData({ type: "set_admin_payout_cbu", adminPayoutCbu: payout.admin_payout_cbu ?? null })
        }
      })
      .catch(() => dispatchData({ type: "set_admin_payout_cbu", adminPayoutCbu: null }))
  }, [authFetch, poolId])

  useEffect(() => {
    void loadList()
    if (isAdmin) {
      void authFetch(`/api/pools/${poolId}/roster`).then(async (res) => {
        if (res.ok) {
          const roster = await res.json()
          dispatchData({
            type: "set_roster_riders",
            rosterRiders: (roster.riders ?? []).map((r: { id: number; name: string }) => ({
              id: r.id,
              name: r.name,
            })),
          })
        }
      })
    }
  }, [authFetch, isAdmin, loadList, poolId])

  useEffect(() => {
    if (data.selectedId != null) {
      void loadDetail(data.selectedId)
    }
  }, [data.selectedId, loadDetail])

  const visibleBusinesses = useMemo(() => {
    if (!data.honorarios) return []
    if (isAdmin) return data.honorarios.businesses
    return data.honorarios.businesses.filter((b) => myBusinessIds.includes(b.business_id))
  }, [data.honorarios, isAdmin, myBusinessIds])

  const visibleCashLines = useMemo(() => {
    if (!data.cashBalances) return []
    if (isAdmin) return data.cashBalances.lines
    return data.cashBalances.lines.filter((l) => myBusinessIds.includes(l.business_id))
  }, [data.cashBalances, isAdmin, myBusinessIds])

  const handleCopyCbu = async () => {
    if (!data.adminPayoutCbu) return
    try {
      await navigator.clipboard.writeText(data.adminPayoutCbu)
    } catch {
      /* ignore */
    }
  }

  const handleCreate = async () => {
    if (!ui.periodStart || !ui.periodEnd) {
      dispatchData({ type: "set_error", error: "Indicá inicio y fin del período." })
      return
    }
    dispatchData({ type: "set_busy", busy: true })
    dispatchData({ type: "set_error", error: null })
    try {
      const res = await authFetch("/api/liquidations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pool_id: poolId,
          period_start: `${ui.periodStart}T00:00:00`,
          period_end: `${ui.periodEnd}T23:59:59`,
        }),
      })
      if (!res.ok) {
        dispatchData({ type: "set_error", error: await res.text() })
        return
      }
      const created: LiquidationRow = await res.json()
      await loadList()
      dispatchData({ type: "set_selected_id", selectedId: created.id })
    } catch (e) {
      dispatchData({ type: "set_error", error: e instanceof Error ? e.message : "Error" })
    } finally {
      dispatchData({ type: "set_busy", busy: false })
    }
  }

  const handleClose = async () => {
    if (data.selectedId == null) return
    if (!confirm("¿Cerrar esta liquidación? Los valores quedarán congelados.")) return
    dispatchData({ type: "set_busy", busy: true })
    dispatchData({ type: "set_error", error: null })
    try {
      const res = await authFetch(`/api/liquidations/${data.selectedId}/close`, { method: "POST" })
      if (!res.ok) {
        dispatchData({ type: "set_error", error: await res.text() })
        return
      }
      await loadList()
      await loadDetail(data.selectedId)
    } catch (e) {
      dispatchData({ type: "set_error", error: e instanceof Error ? e.message : "Error" })
    } finally {
      dispatchData({ type: "set_busy", busy: false })
    }
  }

  const handleCreateAdjustment = async () => {
    if (selected?.status !== "OPEN") {
      dispatchData({
        type: "set_error",
        error: "Solo podés registrar penalizaciones en la liquidación OPEN de la semana en curso.",
      })
      return
    }
    if (!ui.adjRiderId || !ui.adjAmount) {
      dispatchData({ type: "set_error", error: "Indicá rider y monto del ajuste." })
      return
    }
    dispatchData({ type: "set_busy", busy: true })
    dispatchData({ type: "set_error", error: null })
    try {
      const res = await authFetch(`/api/pools/${poolId}/rider-pay-adjustments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rider_id: Number(ui.adjRiderId),
          type: "PENALTY",
          code: "MANUAL_PENALTY",
          amount: Number.parseFloat(ui.adjAmount),
          notes: ui.adjNotes || null,
        }),
      })
      if (!res.ok) {
        dispatchData({ type: "set_error", error: await res.text() })
        return
      }
      dispatchUi({ type: "clear_adj_form" })
      if (data.selectedId != null) await loadDetail(data.selectedId)
    } catch (e) {
      dispatchData({ type: "set_error", error: e instanceof Error ? e.message : "Error" })
    } finally {
      dispatchData({ type: "set_busy", busy: false })
    }
  }

  const selected = data.liquidations.find((l) => l.id === data.selectedId)
  const isOpenSelected = selected?.status === "OPEN"

  return (
    <div className="space-y-5 py-1" data-testid="liquidation-section">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Receipt className="h-4 w-4 text-muted-foreground" />
        Liquidaciones y costos del servicio
      </div>
      <Separator />

      {data.error && <p className="text-sm text-destructive">{data.error}</p>}

      {isAdmin && allowPeriodManagement && (
        <div className="space-y-3 border-b border-border/60 pb-5">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Nuevo período</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">Desde</Label>
              <Input type="date" value={ui.periodStart} onChange={(e) => dispatchUi({ type: "set_period_start", periodStart: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Hasta</Label>
              <Input type="date" value={ui.periodEnd} onChange={(e) => dispatchUi({ type: "set_period_end", periodEnd: e.target.value })} />
            </div>
          </div>
          <Button type="button" size="sm" disabled={data.busy} onClick={() => void handleCreate()}>
            Crear liquidación
          </Button>
        </div>
      )}

      {data.liquidations.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin liquidaciones registradas.</p>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Período</Label>
              <select
                className="h-10 w-full min-w-[16rem] rounded-md border border-input bg-background px-3 text-sm sm:max-w-md"
                value={data.selectedId ?? ""}
                onChange={(e) => dispatchData({ type: "set_selected_id", selectedId: Number(e.target.value) })}
              >
                {data.liquidations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {formatPeriodRange(l.period_start, l.period_end)} · {liquidationStatusLabel(l.status)}
                  </option>
                ))}
              </select>
            </div>
            {selected ? (
              <Badge variant={selected.status === "OPEN" ? "default" : "secondary"}>
                {liquidationStatusLabel(selected.status)}
              </Badge>
            ) : null}
          </div>

          {selected && data.honorarios && (
            <div className="space-y-5">
              <p className="text-xs text-muted-foreground">
                {formatDateTime(selected.period_start)} — {formatDateTime(selected.period_end)}
              </p>

              {data.honorarios.preview && (
                <Alert
                  variant="default"
                  className="border-amber-500/40 bg-amber-500/5"
                  data-testid="liquidation-preview-banner"
                >
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <AlertDescription className="text-amber-900 dark:text-amber-100">
                    Liquidación en curso — valores parciales según turnos check-in/completados, entregas y
                    penalizaciones cargadas. Se congelan al cerrar el período (lunes).
                  </AlertDescription>
                </Alert>
              )}

              {!isOpenSelected && (
                <Alert variant="default" className="border-muted bg-muted/30">
                  <AlertDescription className="text-muted-foreground">
                    Período cerrado: snapshot inmutable. Para cargar penalizaciones usá la liquidación{" "}
                    <strong>EN CURSO</strong>.
                  </AlertDescription>
                </Alert>
              )}

              {data.summary && (
                <div className="grid gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-3">
                  <div className="bg-background px-3 py-2.5 text-sm">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Entregas</p>
                    <p className="font-semibold">{data.summary.orders_delivered_count}</p>
                  </div>
                  <div className="bg-background px-3 py-2.5 text-sm">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Efectivo cobrado</p>
                    <p className="font-semibold">{formatMoney(data.summary.cash_collected_total)}</p>
                  </div>
                  <div className="bg-background px-3 py-2.5 text-sm">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Rendido</p>
                    <p className="font-semibold">{formatMoney(data.summary.cash_settled_total)}</p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={ui.activeTab === "honorarios" ? "default" : "outline"}
                  onClick={() => dispatchUi({ type: "set_active_tab", activeTab: "honorarios" })}
                >
                  Honorarios
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={ui.activeTab === "cash" ? "default" : "outline"}
                  onClick={() => dispatchUi({ type: "set_active_tab", activeTab: "cash" })}
                >
                  <Banknote className="h-3.5 w-3.5 mr-1" />
                  Balance de efectivo
                </Button>
              </div>

              {ui.activeTab === "honorarios" && (
              <>
              <div data-testid="liquidation-business-costs">
                <p className="mb-2 text-sm font-medium">
                  {isAdmin ? "Costos por comercio" : "Tu costo del servicio"}
                </p>
                <div className="overflow-x-auto rounded-lg border border-border/60">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                        <th className="px-3 py-2 font-medium">Comercio</th>
                        <th className="px-3 py-2 font-medium">Entregas</th>
                        <th className="px-3 py-2 font-medium">Igualitario</th>
                        <th className="px-3 py-2 font-medium">Dinámico</th>
                        <th className="px-3 py-2 font-medium">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleBusinesses.map((b) => (
                        <tr key={b.business_id} className="border-b last:border-0">
                          <td className="px-3 py-2 font-medium">{b.business_name}</td>
                          <td className="px-3 py-2">{b.deliveries_count}</td>
                          <td className="px-3 py-2">{formatMoney(b.equal_share)}</td>
                          <td className="px-3 py-2">{formatMoney(b.dynamic_share)}</td>
                          <td className="px-3 py-2 font-semibold">{formatMoney(b.total_cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {isAdmin && (
                <>
                  <div data-testid="liquidation-rider-honorarios">
                    <p className="mb-2 text-sm font-medium">Honorarios por repartidor</p>
                    <div className="overflow-x-auto rounded-lg border border-border/60">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                            <th className="px-3 py-2 font-medium">Repartidor</th>
                            <th className="px-3 py-2 font-medium">Horas</th>
                            <th className="px-3 py-2 font-medium">Bruto</th>
                            <th className="px-3 py-2 font-medium">Penaliz.</th>
                            <th className="px-3 py-2 font-medium">Neto</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.honorarios.riders.map((r) => (
                            <tr key={r.rider_id} className="border-b last:border-0">
                              <td className="px-3 py-2 font-medium">{r.rider_name}</td>
                              <td className="px-3 py-2">{r.hours_billed}</td>
                              <td className="px-3 py-2">{formatMoney(r.gross_honorarium)}</td>
                              <td className="px-3 py-2">{formatMoney(r.penalties_total)}</td>
                              <td className="px-3 py-2 font-semibold">{formatMoney(r.net_honorarium)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {data.honorarios.adjustments.length > 0 && (
                    <div>
                      <p className="mb-2 text-sm font-medium">Ajustes de honorario</p>
                      <div className="overflow-x-auto rounded-lg border border-border/60">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b bg-muted/40 text-left text-muted-foreground">
                              <th className="px-3 py-2 font-medium">Tipo</th>
                              <th className="px-3 py-2 font-medium">Repartidor</th>
                              <th className="px-3 py-2 font-medium">Monto</th>
                              <th className="px-3 py-2 font-medium">Notas</th>
                            </tr>
                          </thead>
                          <tbody>
                            {data.honorarios.adjustments.map((a) => (
                              <tr key={a.id} className="border-b last:border-0">
                                <td className="px-3 py-2">{adjustmentTypeLabel(a.type)}</td>
                                <td className="px-3 py-2">#{a.rider_id}</td>
                                <td className="px-3 py-2">{formatMoney(a.amount)}</td>
                                <td className="px-3 py-2 text-muted-foreground">{a.notes ?? "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {allowManualAdjustments && isOpenSelected && (
                  <div className="space-y-2 border-t border-border/60 pt-4">
                    <p className="text-xs font-medium text-muted-foreground uppercase">Ajuste manual</p>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <select
                        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                        value={ui.adjRiderId}
                        onChange={(e) => dispatchUi({ type: "set_adj_rider_id", adjRiderId: e.target.value })}
                      >
                        <option value="">Rider…</option>
                        {data.rosterRiders.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                      <Input
                        type="number"
                        min={0}
                        step="100"
                        placeholder="Monto ARS"
                        value={ui.adjAmount}
                        onChange={(e) => dispatchUi({ type: "set_adj_amount", adjAmount: e.target.value })}
                      />
                      <Input
                        placeholder="Notas (opcional)"
                        value={ui.adjNotes}
                        onChange={(e) => dispatchUi({ type: "set_adj_notes", adjNotes: e.target.value })}
                      />
                    </div>
                    <Button type="button" size="sm" variant="outline" disabled={data.busy} onClick={() => void handleCreateAdjustment()}>
                      Registrar penalización manual
                    </Button>
                  </div>
                  )}

                  <p className="text-xs text-muted-foreground">
                    Costo total pool: {formatMoney(data.honorarios.pool_total_cost)}
                    {data.honorarios.reconciliation_ok ? " · cuadra ✓" : " · revisar cuadre"}
                  </p>

                  {allowCloseLiquidation && selected.status === "OPEN" && (
                    <Button type="button" size="sm" disabled={data.busy} onClick={() => void handleClose()}>
                      Cerrar liquidación
                    </Button>
                  )}
                </>
              )}
              </>
              )}

              {ui.activeTab === "cash" && data.cashBalances && (
                <div className="space-y-3" data-testid="liquidation-cash-balances">
                  {data.cashBalances.preview && (
                    <Alert variant="default" className="border-amber-500/40 bg-amber-500/5">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      <AlertDescription className="text-amber-900 dark:text-amber-100">
                        Valores parciales del período en curso. Se congelan al cerrar la liquidación.
                      </AlertDescription>
                    </Alert>
                  )}

                  {isAdmin && !data.cashBalances.reconciliation_ok && (
                    <Alert variant="destructive">
                      <AlertTriangle className="h-4 w-4" />
                      <AlertDescription>
                        El efectivo cobrado y el rendido confirmado no cuadran en el pool. Revisá rendiciones
                        pendientes o efectivo en mano de repartidores.
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                          <th className="px-3 py-2 font-medium">Comercio</th>
                          <th className="px-3 py-2 font-medium">Cobrado en sus pedidos</th>
                          <th className="px-3 py-2 font-medium">Recibido en su local</th>
                          <th className="px-3 py-2 font-medium">Saldo a compensar</th>
                          <th className="px-3 py-2 font-medium">Qué hacer</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleCashLines.map((line) => (
                          <tr key={line.business_id} className="border-b last:border-0">
                            <td className="px-3 py-2 font-medium">{line.business_name}</td>
                            <td className="px-3 py-2">{formatMoney(line.cash_origin_total)}</td>
                            <td className="px-3 py-2">{formatMoney(line.cash_destination_total)}</td>
                            <td
                              className={`px-3 py-2 font-semibold ${
                                line.net_balance < 0
                                  ? "text-red-600"
                                  : line.net_balance > 0
                                    ? "text-emerald-600"
                                    : ""
                              }`}
                            >
                              {formatMoney(line.net_balance)}
                            </td>
                            <td className="px-3 py-2 text-xs text-muted-foreground max-w-xs">
                              {cashActionLabel(line)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      {isAdmin && (
                        <tfoot>
                          <tr className="bg-muted/30 text-xs font-medium">
                            <td className="px-3 py-2">Totales hub</td>
                            <td className="px-3 py-2">{formatMoney(data.cashBalances.pool_cash_collected_total)}</td>
                            <td className="px-3 py-2">
                              {formatMoney(data.cashBalances.pool_cash_settled_confirmed_total)}
                            </td>
                            <td className="px-3 py-2" colSpan={2}>
                              {data.cashBalances.reconciliation_ok ? "Cuadra ✓" : "No cuadra"}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>

                  {data.adminPayoutCbu && (
                    <div className="border-t border-border/60 pt-4 text-sm">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        CBU administrador del pool
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs break-all">{data.adminPayoutCbu}</span>
                        <Button type="button" size="sm" variant="outline" onClick={() => void handleCopyCbu()}>
                          <Copy className="h-3.5 w-3.5 mr-1" />
                          Copiar
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
