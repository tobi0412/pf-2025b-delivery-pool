"use client"

import Link from "next/link"
import {
  AlertCircle,
  Ban,
  BarChart3,
  Building2,
  Clock,
  Gauge,
  MapPin,
  Package,
  Scale,
  Shield,
  Timer,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BusinessShareBarChart, OrdersByHourChart } from "@/components/metrics/MetricsCharts"
import { MetricsPeriodSelector } from "@/components/metrics/MetricsPeriodSelector"
import {
  MetricCard,
  MetricGrid,
  MetricsAlertStrip,
  MetricsCallout,
  MetricsOverviewStrip,
  MetricsSubheading,
  MetricsTabPanel,
  MetricsTable,
  MetricsToolbarCard,
  QuotaBar,
  SuccessRateBadge,
  TabLoadingSkeleton,
} from "@/components/metrics/MetricsUi"
import { CommerceAlert, CommerceHero } from "@/components/commerce/commerce-ui"
import { PoolSelector } from "@/components/pool/pool-ui"
import type {
  BusinessEquityRow,
  BusinessQualityRow,
  MetricsPeriod,
  MetricsPeriodInfo,
  PoolAdminCapacityMetrics,
  PoolAdminEquityMetrics,
  PoolAdminFinancialMetrics,
  PoolAdminGovernanceMetrics,
  PoolAdminOperationsMetrics,
  PoolAdminQualityMetrics,
} from "@/lib/metrics-api"
import { formatMinutes, formatMoney, formatPct, formatPlanningWaitSlowHint, METRICS_PLANNING_WAIT } from "@/lib/metrics-api"

type AdminPoolOption = { id: number; name: string }

type Props = {
  pools: AdminPoolOption[]
  selectedPoolId: number | null
  onPoolChange: (poolId: number) => void
  poolName: string | null
  operations: PoolAdminOperationsMetrics | null
  capacity: PoolAdminCapacityMetrics | null
  quality: PoolAdminQualityMetrics | null
  equity: PoolAdminEquityMetrics | null
  financial: PoolAdminFinancialMetrics | null
  governance: PoolAdminGovernanceMetrics | null
  periodInfo: MetricsPeriodInfo | null
  loadingOperations: boolean
  loadingCapacity: boolean
  loadingQuality: boolean
  loadingEquity: boolean
  loadingFinancial: boolean
  loadingGovernance: boolean
  error: string | null
  period: MetricsPeriod
  onPeriodChange: (period: MetricsPeriod) => void
  onRefresh: () => void
  refreshing: boolean
}

const TAB_ITEMS = [
  { value: "operations", label: "Operación", icon: BarChart3 },
  { value: "capacity", label: "Capacidad", icon: Gauge },
  { value: "quality", label: "Socios", icon: Building2 },
  { value: "financial", label: "Dinero", icon: Wallet },
  { value: "governance", label: "Gobierno", icon: Shield },
] as const

export function AdminPoolMetricsDashboard({
  pools,
  selectedPoolId,
  onPoolChange,
  poolName,
  operations,
  capacity,
  quality,
  equity,
  financial,
  governance,
  periodInfo,
  loadingOperations,
  loadingCapacity,
  loadingQuality,
  loadingEquity,
  loadingFinancial,
  loadingGovernance,
  error,
  period,
  onPeriodChange,
  onRefresh,
  refreshing,
}: Props) {
  const poolId = selectedPoolId
  const hasAlerts =
    (governance?.join_requests_pending ?? 0) > 0 ||
    (financial?.riders_cash_blocked_count ?? 0) > 0 ||
    (governance?.orders_outside_radius_count ?? 0) > 0

  return (
    <div className="space-y-6">
      <CommerceHero
        eyebrow="Administración del pool"
        title={poolName ?? "Métricas del pool"}
        description="Operación, flota, socios, dinero y gobierno de tu pool cooperativo en el período elegido."
      />

      {pools.length > 1 && selectedPoolId != null ? (
        <PoolSelector
          pools={pools.map((pool) => ({ id: pool.id, name: pool.name }))}
          activePoolId={selectedPoolId}
          onSelect={onPoolChange}
        />
      ) : null}

      <MetricsToolbarCard>
        <MetricsPeriodSelector
          period={period}
          periodInfo={periodInfo}
          loadingPeriod={loadingOperations}
          onPeriodChange={onPeriodChange}
          onRefresh={onRefresh}
          refreshing={refreshing}
          embedded
        />
      </MetricsToolbarCard>

      {error ? (
        <CommerceAlert variant="error">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error}</p>
          </div>
        </CommerceAlert>
      ) : null}

      {poolId == null ? (
        <Card className="border-dashed p-12 text-center">
          <Users className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-3 font-semibold">No hay pool asignado</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuando tengas un pool bajo tu administración, las métricas aparecerán acá.
          </p>
        </Card>
      ) : (
        <>
          {hasAlerts && governance && financial ? (
            <MetricsAlertStrip>
              {(governance.join_requests_pending ?? 0) > 0 ? (
                <Badge variant="outline" className="border-amber-600/40 bg-background/60">
                  {governance.join_requests_pending} solicitud(es) pendiente(s)
                </Badge>
              ) : null}
              {(financial.riders_cash_blocked_count ?? 0) > 0 ? (
                <Badge variant="outline" className="border-amber-600/40 bg-background/60">
                  {financial.riders_cash_blocked_count} rider(s) bloqueado(s)
                </Badge>
              ) : null}
              {(governance.orders_outside_radius_count ?? 0) > 0 ? (
                <Badge variant="outline" className="border-amber-600/40 bg-background/60">
                  {governance.orders_outside_radius_count} pedido(s) fuera del radio
                </Badge>
              ) : null}
              <Button variant="link" size="sm" className="h-auto p-0 text-amber-950 dark:text-amber-100" asChild>
                <Link href="/pools?tab=solicitudes">Revisar</Link>
              </Button>
            </MetricsAlertStrip>
          ) : null}

          <MetricsOverviewStrip loading={loadingOperations && !operations}>
            {operations ? (
              <>
                <MetricCard
                  icon={Package}
                  label="Entregados"
                  value={operations.delivered_count}
                  hint={`${operations.cancelled_count} cancelados`}
                />
                <MetricCard
                  icon={TrendingUp}
                  label="Tasa de éxito"
                  value={formatPct(operations.success_rate)}
                  tone={
                    operations.success_rate != null && operations.success_rate >= 0.9
                      ? "success"
                      : "default"
                  }
                />
                <MetricCard
                  icon={Timer}
                  label="Backlog READY"
                  value={operations.ready_backlog_count}
                  tone={operations.ready_backlog_count > 5 ? "warning" : "default"}
                />
                <MetricCard
                  icon={Clock}
                  label={METRICS_PLANNING_WAIT.typicalLabel}
                  value={formatMinutes(operations.planning_wait_p50_minutes)}
                  hint={formatPlanningWaitSlowHint(operations.planning_wait_p95_minutes)}
                />
                {capacity ? (
                  <MetricCard
                    icon={Users}
                    label="Motos en turno"
                    value={capacity.riders_on_shift_now}
                    hint={`${capacity.riders_active_count} activas`}
                  />
                ) : (
                  <MetricCard icon={Users} label="Motos en turno" value="—" />
                )}
              </>
            ) : null}
          </MetricsOverviewStrip>

          <Tabs defaultValue="operations" className="space-y-4">
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1 bg-muted/40 p-1 sm:grid-cols-3 lg:grid-cols-5">
              {TAB_ITEMS.map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="gap-1.5 data-[state=active]:shadow-sm"
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                  <TabLoadingDot
                    active={
                      (value === "operations" && loadingOperations) ||
                      (value === "capacity" && loadingCapacity) ||
                      (value === "quality" && (loadingQuality || loadingEquity)) ||
                      (value === "financial" && loadingFinancial) ||
                      (value === "governance" && loadingGovernance)
                    }
                  />
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="operations" className="mt-0 space-y-4">
              {loadingOperations && !operations ? (
                <TabLoadingSkeleton />
              ) : operations ? (
                <MetricsTabPanel
                  title="Demanda y presión operativa"
                  subtitle="Entregas por hora y cola de pedidos listos"
                  icon={BarChart3}
                >
                  <MetricGrid cols="three">
                    <MetricCard label="Backlog READY" value={operations.ready_backlog_count} icon={Timer} tone={operations.ready_backlog_count > 0 ? "warning" : "default"} />
                    <MetricCard label={METRICS_PLANNING_WAIT.typicalLabel} value={formatMinutes(operations.planning_wait_p50_minutes)} icon={Clock} />
                    <MetricCard label={METRICS_PLANNING_WAIT.slowLabel} value={formatMinutes(operations.planning_wait_p95_minutes)} icon={Clock} />
                  </MetricGrid>
                  <OrdersByHourChart data={operations.orders_by_hour} />
                </MetricsTabPanel>
              ) : null}
            </TabsContent>

            <TabsContent value="capacity" className="mt-0 space-y-4">
              {loadingCapacity && !capacity ? (
                <TabLoadingSkeleton />
              ) : capacity ? (
                <MetricsTabPanel
                  title="Flota y turnos"
                  subtitle="Cumplimiento de turnos y disponibilidad de repartidores"
                  icon={Gauge}
                >
                  <MetricGrid cols="auto">
                    <QuotaBar
                      label="Turnos cumplidos"
                      current={capacity.shift_completed_count}
                      max={capacity.shift_reserved_count || null}
                    />
                    <MetricCard label="No-shows" value={capacity.shift_no_show_count} icon={Ban} tone={capacity.shift_no_show_count > 0 ? "warning" : "default"} />
                    <MetricCard label="Cumplimiento" value={formatPct(capacity.shift_completion_rate)} icon={TrendingUp} />
                    <MetricCard label="Entregas / moto" value={capacity.orders_per_active_rider?.toFixed(1) ?? "—"} icon={Package} />
                    <MetricCard label="Motos activas" value={capacity.riders_active_count} icon={Users} />
                    <MetricCard label="En turno ahora" value={capacity.riders_on_shift_now} icon={Users} />
                    <MetricCard label="Bloqueados" value={capacity.riders_cash_blocked_count} icon={Ban} tone={capacity.riders_cash_blocked_count > 0 ? "warning" : "default"} />
                  </MetricGrid>
                </MetricsTabPanel>
              ) : null}
            </TabsContent>

            <TabsContent value="quality" className="mt-0 space-y-4">
              {loadingQuality && !quality ? (
                <TabLoadingSkeleton />
              ) : quality ? (
                <>
                  <MetricsTabPanel
                    title="Calidad por comercio"
                    subtitle="Entregas, tiempos e incidentes por socio"
                    icon={Building2}
                  >
                    <QualityTable rows={quality.businesses} />
                  </MetricsTabPanel>
                  {loadingEquity && !equity ? (
                    <TabLoadingSkeleton />
                  ) : equity ? (
                    <MetricsTabPanel
                      title="Equidad de uso"
                      subtitle="Participación en entregas y costo por comercio"
                      icon={Scale}
                      actions={
                        equity.top_business_usage_share_pct != null ? (
                          <Badge variant="secondary">
                            Top: {formatPct(equity.top_business_usage_share_pct)}
                          </Badge>
                        ) : null
                      }
                    >
                      <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
                        <BusinessShareBarChart
                          data={equity.businesses.map((row) => ({
                            name: row.business_name,
                            value: row.delivered_count,
                            sharePct: row.usage_share_pct,
                          }))}
                        />
                        <EquityTable rows={equity.businesses} />
                      </div>
                    </MetricsTabPanel>
                  ) : null}
                </>
              ) : null}
            </TabsContent>

            <TabsContent value="financial" className="mt-0 space-y-4">
              {loadingFinancial && !financial ? (
                <TabLoadingSkeleton />
              ) : financial ? (
                <>
                  <MetricsTabPanel
                    title="Resumen financiero"
                    subtitle="Honorarios, penalizaciones y efectivo del pool"
                    icon={Wallet}
                    actions={
                      <Button variant="outline" size="sm" asChild>
                        <Link href="/liquidaciones">Liquidaciones</Link>
                      </Button>
                    }
                  >
                    <MetricGrid cols="six">
                      <MetricCard label="Honorarios" value={formatMoney(financial.pool_total_cost)} icon={Wallet} />
                      <MetricCard label="Penalizaciones" value={formatMoney(financial.penalties_total)} icon={Ban} />
                      <MetricCard label="Efectivo cobrado" value={formatMoney(financial.cash_collected_total)} icon={Wallet} />
                      <MetricCard label="Efectivo rendido" value={formatMoney(financial.cash_settled_total)} icon={Wallet} />
                      <MetricCard label="Comp. pendiente" value={financial.pending_daily_compensation_cycles} icon={Clock} tone={financial.pending_daily_compensation_cycles > 0 ? "warning" : "default"} />
                      <MetricCard label="Riders bloqueados" value={financial.riders_cash_blocked_count} icon={Ban} tone={financial.riders_cash_blocked_count > 0 ? "warning" : "default"} />
                    </MetricGrid>
                    {financial.cash_collected_total !== financial.cash_settled_total ? (
                      <MetricsCallout>
                        Diferencia cobrado vs rendido:{" "}
                        {formatMoney(financial.cash_collected_total - financial.cash_settled_total)}. Revisá
                        rendiciones en liquidaciones.
                      </MetricsCallout>
                    ) : null}
                  </MetricsTabPanel>
                  <MetricsTabPanel title="Costo por comercio" subtitle="Distribución de honorarios" icon={Scale}>
                    <EquityTable rows={financial.business_balances} hideShare />
                  </MetricsTabPanel>
                </>
              ) : null}
            </TabsContent>

            <TabsContent value="governance" className="mt-0 space-y-4">
              {loadingGovernance && !governance ? (
                <TabLoadingSkeleton />
              ) : governance ? (
                <MetricsTabPanel
                  title="Gobierno del pool"
                  subtitle="Membresía, solicitudes y radio operativo"
                  icon={Shield}
                  actions={
                    poolId ? (
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/pools/${poolId}/admin`}>Configuración</Link>
                      </Button>
                    ) : null
                  }
                >
                  <MetricGrid cols="four">
                    <QuotaBar label="Comercios" current={governance.businesses_count} max={governance.max_businesses} />
                    <QuotaBar label="Repartidores" current={governance.riders_count} max={governance.max_riders} />
                    <MetricCard label="Solic. pendientes" value={governance.join_requests_pending} icon={Shield} tone={governance.join_requests_pending > 0 ? "warning" : "default"} />
                    <MetricCard label="Fuera del radio" value={governance.orders_outside_radius_count} icon={MapPin} tone={governance.orders_outside_radius_count > 0 ? "warning" : "default"} />
                  </MetricGrid>
                  <MetricsSubheading>Solicitudes de ingreso</MetricsSubheading>
                  <MetricGrid cols="three">
                    <MetricCard label="Aceptadas" value={governance.join_requests_accepted} icon={Shield} />
                    <MetricCard label="Rechazadas" value={governance.join_requests_rejected} icon={Ban} />
                    <MetricCard label="Expulsiones fraude" value={governance.pool_removals_fraud} icon={Ban} />
                  </MetricGrid>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <Link href="/pools?tab=solicitudes">Gestionar solicitudes</Link>
                    </Button>
                  </div>
                </MetricsTabPanel>
              ) : null}
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  )
}

function TabLoadingDot({ active }: { active: boolean }) {
  if (!active) return null
  return <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
}

function QualityTable({ rows }: { rows: BusinessQualityRow[] }) {
  return (
    <MetricsTable
      emptyMessage="Sin comercios activos en el pool."
      columns={[
        { key: "name", label: "Comercio" },
        { key: "delivered", label: "Entregados", align: "right" },
        { key: "success", label: "Éxito", align: "right" },
        { key: "time", label: "Tiempo prom.", align: "right" },
        { key: "abandoned", label: "Abandonos", align: "right" },
      ]}
      rows={rows.map((row) => ({
        key: row.business_id,
        cells: {
          name: row.business_name,
          delivered: row.delivered_count,
          success: <SuccessRateBadge rate={row.success_rate} />,
          time: formatMinutes(row.avg_total_delivery_minutes),
          abandoned: row.orders_abandoned_count,
        },
      }))}
    />
  )
}

function EquityTable({
  rows,
  hideShare,
}: {
  rows: BusinessEquityRow[]
  hideShare?: boolean
}) {
  const columns = hideShare
    ? [
        { key: "name", label: "Comercio" },
        { key: "delivered", label: "Entregas", align: "right" as const },
        { key: "cost", label: "Costo", align: "right" as const },
      ]
    : [
        { key: "name", label: "Comercio" },
        { key: "delivered", label: "Entregas", align: "right" as const },
        { key: "usage", label: "% uso", align: "right" as const },
        { key: "cost", label: "Costo", align: "right" as const },
        { key: "costShare", label: "% costo", align: "right" as const },
      ]

  return (
    <MetricsTable
      emptyMessage="Sin datos de costos en el período."
      columns={columns}
      rows={rows.map((row) => ({
        key: row.business_id,
        cells: hideShare
          ? {
              name: row.business_name,
              delivered: row.delivered_count,
              cost: formatMoney(row.total_cost),
            }
          : {
              name: row.business_name,
              delivered: row.delivered_count,
              usage: formatPct(row.usage_share_pct),
              cost: formatMoney(row.total_cost),
              costShare: formatPct(row.cost_share_pct),
            },
      }))}
    />
  )
}
