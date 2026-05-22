"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { apiFetch } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Receipt, AlertTriangle, Copy, Banknote } from "lucide-react"

type LiquidationRow = {
  id: number
  pool_id: number
  period_start: string
  period_end: string
  status: string
  created_at: string
  closed_at: string | null
}

type LiquidationSummary = {
  liquidation_id: number
  pool_id: number
  delivered_count: number
  cash_collected: number
  cash_settled: number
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

type LiquidationTab = "honorarios" | "cash"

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

function cashActionLabel(line: CashBalanceLine): string {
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
  const [liquidations, setLiquidations] = useState<LiquidationRow[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [honorarios, setHonorarios] = useState<HonorarioPreview | null>(null)
  const [cashBalances, setCashBalances] = useState<CashBalancePreview | null>(null)
  const [activeTab, setActiveTab] = useState<LiquidationTab>("honorarios")
  const [adminPayoutCbu, setAdminPayoutCbu] = useState<string | null>(null)
  const [summary, setSummary] = useState<LiquidationSummary | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [periodStart, setPeriodStart] = useState("")
  const [periodEnd, setPeriodEnd] = useState("")
  const [adjRiderId, setAdjRiderId] = useState("")
  const [adjAmount, setAdjAmount] = useState("")
  const [adjNotes, setAdjNotes] = useState("")
  const [rosterRiders, setRosterRiders] = useState<{ id: number; name: string }[]>([])

  const loadList = useCallback(async () => {
    const res = await authFetch(`/api/liquidations/pool/${poolId}`)
    if (res.ok) {
      const rows: LiquidationRow[] = await res.json()
      setLiquidations(rows)
      if (rows.length > 0) {
        setSelectedId((prev) => {
          if (prev != null && rows.some((l) => l.id === prev)) return prev
          const open = rows.find((l) => l.status === "OPEN")
          return open?.id ?? rows[0].id
        })
      }
    }
  }, [authFetch, poolId])

  const loadDetail = useCallback(
    async (id: number) => {
      const cashPath = isAdmin
        ? `/api/liquidations/${id}/cash-balances/matrix`
        : `/api/liquidations/${id}/cash-balances`
      const [hRes, sRes, cRes] = await Promise.all([
        authFetch(`/api/liquidations/${id}/honorarios`),
        authFetch(`/api/liquidations/${id}/summary`),
        authFetch(cashPath),
      ])
      if (hRes.ok) setHonorarios(await hRes.json())
      if (sRes.ok) setSummary(await sRes.json())
      if (cRes.ok) setCashBalances(await cRes.json())
      else setCashBalances(null)
    },
    [authFetch, isAdmin]
  )

  useEffect(() => {
    void authFetch(`/api/pools/${poolId}/payout-info`)
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json()
          setAdminPayoutCbu(data.admin_payout_cbu ?? null)
        }
      })
      .catch(() => setAdminPayoutCbu(null))
  }, [authFetch, poolId])

  useEffect(() => {
    void loadList()
    if (isAdmin) {
      void authFetch(`/api/pools/${poolId}/roster`).then(async (res) => {
        if (res.ok) {
          const data = await res.json()
          setRosterRiders(
            (data.riders ?? []).map((r: { id: number; name: string }) => ({ id: r.id, name: r.name }))
          )
        }
      })
    }
  }, [authFetch, isAdmin, loadList, poolId])

  useEffect(() => {
    if (selectedId != null) {
      void loadDetail(selectedId)
    }
  }, [selectedId, loadDetail])

  const visibleBusinesses = useMemo(() => {
    if (!honorarios) return []
    if (isAdmin) return honorarios.businesses
    return honorarios.businesses.filter((b) => myBusinessIds.includes(b.business_id))
  }, [honorarios, isAdmin, myBusinessIds])

  const visibleCashLines = useMemo(() => {
    if (!cashBalances) return []
    if (isAdmin) return cashBalances.lines
    return cashBalances.lines.filter((l) => myBusinessIds.includes(l.business_id))
  }, [cashBalances, isAdmin, myBusinessIds])

  const handleCopyCbu = async () => {
    if (!adminPayoutCbu) return
    try {
      await navigator.clipboard.writeText(adminPayoutCbu)
    } catch {
      /* ignore */
    }
  }

  const handleCreate = async () => {
    if (!periodStart || !periodEnd) {
      setError("Indicá inicio y fin del período.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch("/api/liquidations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pool_id: poolId,
          period_start: `${periodStart}T00:00:00`,
          period_end: `${periodEnd}T23:59:59`,
        }),
      })
      if (!res.ok) {
        setError(await res.text())
        return
      }
      const created: LiquidationRow = await res.json()
      await loadList()
      setSelectedId(created.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleClose = async () => {
    if (selectedId == null) return
    if (!confirm("¿Cerrar esta liquidación? Los valores quedarán congelados.")) return
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch(`/api/liquidations/${selectedId}/close`, { method: "POST" })
      if (!res.ok) {
        setError(await res.text())
        return
      }
      await loadList()
      await loadDetail(selectedId)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleCreateAdjustment = async () => {
    if (selected?.status !== "OPEN") {
      setError("Solo podés registrar penalizaciones en la liquidación OPEN de la semana en curso.")
      return
    }
    if (!adjRiderId || !adjAmount) {
      setError("Indicá rider y monto del ajuste.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch(`/api/pools/${poolId}/honorario-adjustments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rider_id: Number(adjRiderId),
          type: "PENALTY",
          code: "MANUAL_PENALTY",
          amount: Number.parseFloat(adjAmount),
          notes: adjNotes || null,
        }),
      })
      if (!res.ok) {
        setError(await res.text())
        return
      }
      setAdjAmount("")
      setAdjNotes("")
      if (selectedId != null) await loadDetail(selectedId)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const selected = liquidations.find((l) => l.id === selectedId)
  const isOpenSelected = selected?.status === "OPEN"

  return (
    <div className="border-t px-5 py-4 space-y-4" data-testid="liquidation-section">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Receipt className="h-4 w-4 text-muted-foreground" />
        Liquidaciones y costos del servicio
      </div>
      <Separator />

      {error && <p className="text-sm text-destructive">{error}</p>}

      {isAdmin && allowPeriodManagement && (
        <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Nuevo período</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">Desde</Label>
              <Input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Hasta</Label>
              <Input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
            </div>
          </div>
          <Button type="button" size="sm" disabled={busy} onClick={() => void handleCreate()}>
            Crear liquidación
          </Button>
        </div>
      )}

      {liquidations.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin liquidaciones registradas.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {liquidations.map((l) => (
              <Button
                key={l.id}
                type="button"
                size="sm"
                variant={l.id === selectedId ? "default" : "outline"}
                onClick={() => setSelectedId(l.id)}
              >
                #{l.id}{" "}
                <Badge
                  variant={l.status === "OPEN" ? "default" : "secondary"}
                  className="ml-1 text-[10px] font-normal"
                >
                  {l.status === "OPEN" ? "EN CURSO" : l.status}
                </Badge>
              </Button>
            ))}
          </div>

          {selected && honorarios && (
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Período: {formatDateTime(selected.period_start)} — {formatDateTime(selected.period_end)}
              </p>

              {honorarios.preview && (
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

              {summary && (
                <div className="grid gap-2 sm:grid-cols-3 text-sm">
                  <div className="rounded-md bg-muted/50 px-3 py-2">
                    Entregas: <strong>{summary.delivered_count}</strong>
                  </div>
                  <div className="rounded-md bg-muted/50 px-3 py-2">
                    Efectivo cobrado: <strong>{formatMoney(summary.cash_collected)}</strong>
                  </div>
                  <div className="rounded-md bg-muted/50 px-3 py-2">
                    Rendido: <strong>{formatMoney(summary.cash_settled)}</strong>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={activeTab === "honorarios" ? "default" : "outline"}
                  onClick={() => setActiveTab("honorarios")}
                >
                  Honorarios
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={activeTab === "cash" ? "default" : "outline"}
                  onClick={() => setActiveTab("cash")}
                >
                  <Banknote className="h-3.5 w-3.5 mr-1" />
                  Balance de efectivo
                </Button>
              </div>

              {activeTab === "honorarios" && (
              <>
              <div data-testid="liquidation-business-costs">
                <p className="text-sm font-medium mb-2">
                  {isAdmin ? "Costos por comercio" : "Tu costo del servicio"}
                </p>
                <ul className="space-y-2">
                  {visibleBusinesses.map((b) => (
                    <li key={b.business_id} className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
                      <span className="font-medium">{b.business_name}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · {b.deliveries_count} entregas · igualitario {formatMoney(b.equal_share)} · dinámico{" "}
                        {formatMoney(b.dynamic_share)} · total {formatMoney(b.total_cost)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {isAdmin && (
                <>
                  <div data-testid="liquidation-rider-honorarios">
                    <p className="text-sm font-medium mb-2">Honorarios por repartidor</p>
                    <ul className="space-y-2">
                      {honorarios.riders.map((r) => (
                        <li key={r.rider_id} className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
                          <span className="font-medium">{r.rider_name}</span>
                          <span className="text-muted-foreground block sm:inline">
                            {" "}
                            · {r.hours_billed} h · bruto {formatMoney(r.gross_honorario)} · penaliz.{" "}
                            {formatMoney(r.penalties_total)} · neto {formatMoney(r.net_honorario)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {honorarios.adjustments.length > 0 && (
                    <div>
                      <p className="text-sm font-medium mb-2">Ajustes de honorario</p>
                      <ul className="space-y-1 max-h-40 overflow-y-auto text-xs">
                        {honorarios.adjustments.map((a) => (
                          <li key={a.id} className="rounded bg-muted/40 px-2 py-1">
                            {a.code} · rider #{a.rider_id} · {a.type} {formatMoney(a.amount)}
                            {a.notes ? ` — ${a.notes}` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {allowManualAdjustments && isOpenSelected && (
                  <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase">Ajuste manual</p>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <select
                        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                        value={adjRiderId}
                        onChange={(e) => setAdjRiderId(e.target.value)}
                      >
                        <option value="">Rider…</option>
                        {rosterRiders.map((r) => (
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
                        value={adjAmount}
                        onChange={(e) => setAdjAmount(e.target.value)}
                      />
                      <Input
                        placeholder="Notas (opcional)"
                        value={adjNotes}
                        onChange={(e) => setAdjNotes(e.target.value)}
                      />
                    </div>
                    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void handleCreateAdjustment()}>
                      Registrar penalización manual
                    </Button>
                  </div>
                  )}

                  <p className="text-xs text-muted-foreground">
                    Costo total pool: {formatMoney(honorarios.costo_total_pool)}
                    {honorarios.reconciliation_ok ? " · cuadra ✓" : " · revisar cuadre"}
                  </p>

                  {allowCloseLiquidation && selected.status === "OPEN" && (
                    <Button type="button" size="sm" disabled={busy} onClick={() => void handleClose()}>
                      Cerrar liquidación
                    </Button>
                  )}
                </>
              )}
              </>
              )}

              {activeTab === "cash" && cashBalances && (
                <div className="space-y-3" data-testid="liquidation-cash-balances">
                  {cashBalances.preview && (
                    <Alert variant="default" className="border-amber-500/40 bg-amber-500/5">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      <AlertDescription className="text-amber-900 dark:text-amber-100">
                        Valores parciales del período en curso. Se congelan al cerrar la liquidación.
                      </AlertDescription>
                    </Alert>
                  )}

                  {isAdmin && !cashBalances.reconciliation_ok && (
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
                          <th className="px-3 py-2 font-medium">Cobrado (origen)</th>
                          <th className="px-3 py-2 font-medium">Recibido (destino)</th>
                          <th className="px-3 py-2 font-medium">Balance</th>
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
                            <td className="px-3 py-2">{formatMoney(cashBalances.pool_cash_collected_total)}</td>
                            <td className="px-3 py-2">
                              {formatMoney(cashBalances.pool_cash_settled_confirmed_total)}
                            </td>
                            <td className="px-3 py-2" colSpan={2}>
                              {cashBalances.reconciliation_ok ? "Cuadra ✓" : "No cuadra"}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>

                  {adminPayoutCbu && (
                    <div className="rounded-lg border bg-muted/20 px-3 py-2 text-sm">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        CBU administrador del pool
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="font-mono text-xs break-all">{adminPayoutCbu}</span>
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
