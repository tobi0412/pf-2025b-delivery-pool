"use client"

import type { ComponentType, ReactNode } from "react"
import Link from "next/link"
import {
  AlertCircle,
  Ban,
  BarChart3,
  Clock,
  MapPin,
  Package,
  Timer,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  BucketBarChart,
  OrdersByDayChart,
  OrdersByHourChart,
  OrdersByWeekdayChart,
} from "@/components/metrics/MetricsCharts"
import { MetricsPeriodSelector } from "@/components/metrics/MetricsPeriodSelector"
import { MetricsSection } from "@/components/metrics/MetricsSection"
import {
  MetricCard,
  MetricGrid,
  MetricsCallout,
  MetricsOverviewStrip,
  MetricsToolbarCard,
  TrendBadge,
} from "@/components/metrics/MetricsUi"
import {
  CommerceAlert,
  CommerceHero,
  CommercePanelTitle,
  commercePanelClass,
  commercePanelHeaderClass,
} from "@/components/commerce/commerce-ui"
import type {
  BusinessCashMetrics,
  BusinessFinancialMetrics,
  BusinessOperationalMetrics,
  BusinessTrustMetrics,
  MetricsPeriod,
  MetricsPeriodInfo,
} from "@/lib/metrics-api"
import {
  formatDelta,
  formatMinutes,
  formatMoney,
  formatPct,
} from "@/lib/metrics-api"
import { cn } from "@/lib/utils"

type Props = {
  operational: BusinessOperationalMetrics | null
  operationalSummary: BusinessOperationalMetrics | null
  operationalCharts: BusinessOperationalMetrics | null
  financial: BusinessFinancialMetrics | null
  cash: BusinessCashMetrics | null
  trust: BusinessTrustMetrics | null
  periodInfo: MetricsPeriodInfo | null
  loadingSummary: boolean
  loadingCharts: boolean
  loadingFinancial: boolean
  loadingCash: boolean
  loadingTrust: boolean
  error: string | null
  period: MetricsPeriod
  onPeriodChange: (period: MetricsPeriod) => void
  onRefresh: () => void
  refreshing: boolean
  poolId: number | null
}

export function BusinessMetricsDashboard({
  operational,
  operationalSummary,
  operationalCharts,
  financial,
  cash,
  trust,
  periodInfo,
  loadingSummary,
  loadingCharts,
  loadingFinancial,
  loadingCash,
  loadingTrust,
  error,
  period,
  onPeriodChange,
  onRefresh,
  refreshing,
  poolId,
}: Props) {
  const showCashSection = cash?.has_cash_activity ?? loadingCash

  return (
    <div className="space-y-8">
      <CommerceHero
        eyebrow="Cooperativa"
        title="Métricas"
        description="Tu comercio en el pool: operación, costo y efectivo del período."
      />

      <MetricsToolbarCard>
        <MetricsPeriodSelector
          period={period}
          periodInfo={periodInfo}
          loadingPeriod={loadingSummary}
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
        <Card className="border-dashed p-10 text-center">
          <Users className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-3 font-semibold">Unite a un pool para ver métricas</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Las métricas cooperativas aparecen cuando tu comercio forma parte de un pool.
          </p>
          <Button className="mt-4" asChild>
            <Link href="/pools">Explorar pools</Link>
          </Button>
        </Card>
      ) : (
        <>
          <MetricsSection title="Operación" loading={loadingSummary && !operationalSummary}>
            <MetricsOverviewStrip loading={loadingSummary && !operationalSummary}>
              {operationalSummary ? (
                <>
                  <MetricCard
                    icon={Package}
                    label="Entregados"
                    value={operationalSummary.delivered_count}
                    hint={formatDelta(operationalSummary.delivered_count, operationalSummary.previous_delivered_count) ?? undefined}
                  />
                  <MetricCard icon={Ban} label="Cancelados" value={operationalSummary.cancelled_count} />
                  <MetricCard
                    icon={TrendingUp}
                    label="Tasa de éxito"
                    value={formatPct(operationalSummary.success_rate)}
                    hint={formatDelta(operationalSummary.success_rate, operationalSummary.previous_success_rate) ?? undefined}
                    tone={
                      operationalSummary.success_rate != null && operationalSummary.success_rate >= 0.9
                        ? "success"
                        : "default"
                    }
                  />
                  <MetricCard
                    icon={Timer}
                    label={`Asignados < ${operationalSummary.assignment_threshold_minutes} min`}
                    value={formatPct(operationalSummary.assigned_within_threshold_pct)}
                  />
                  <MetricCard
                    icon={BarChart3}
                    label="Cobertura pico"
                    value={formatPct(operationalSummary.peak_hour_coverage_pct)}
                  />
                </>
              ) : null}
            </MetricsOverviewStrip>

            {operationalSummary ? (
              <MetricGrid cols="three">
                <MetricCard
                  icon={Ban}
                  label="Cancel. antes de asignar"
                  value={operationalSummary.cancelled_before_assignment_count}
                />
                <MetricCard
                  icon={Ban}
                  label="Cancel. después de asignar"
                  value={operationalSummary.cancelled_after_assignment_count}
                />
                <MetricCard
                  icon={BarChart3}
                  label="Uso del pool"
                  value={formatPct(operationalSummary.pool_share_pct)}
                  hint={`${operationalSummary.delivered_count} / ${operationalSummary.pool_delivered_count} entregas`}
                />
              </MetricGrid>
            ) : null}

            <div className="grid gap-4 xl:grid-cols-2">
              <MetricsPanel title="Pedidos por día" icon={BarChart3}>
                {operationalCharts && operational ? (
                  <OrdersByDayChart data={operational.orders_by_day} />
                ) : (
                  <ChartSkeleton loading={loadingCharts} />
                )}
              </MetricsPanel>
              <MetricsPanel title="Tiempos de entrega" icon={Clock}>
                {operationalCharts && operational ? (
                  <MetricGrid cols="three">
                    <TimeStat label="Asignación (prom / med)" avg={operational.avg_assignment_minutes} median={operational.median_assignment_minutes} />
                    <TimeStat label="Retiro (prom / med)" avg={operational.avg_pickup_minutes} median={operational.median_pickup_minutes} />
                    <TimeStat
                      label="Entrega total (prom / med)"
                      avg={operational.avg_total_delivery_minutes}
                      median={operational.median_total_delivery_minutes}
                      hint={formatDelta(operational.avg_total_delivery_minutes, operational.previous_avg_total_delivery_minutes) ?? undefined}
                    />
                  </MetricGrid>
                ) : (
                  <ChartSkeleton loading={loadingCharts} tall />
                )}
              </MetricsPanel>
              <MetricsPanel title="Por franja horaria" icon={Clock}>
                {operationalCharts && operational ? (
                  <OrdersByHourChart data={operational.orders_by_hour} />
                ) : (
                  <ChartSkeleton loading={loadingCharts} />
                )}
              </MetricsPanel>
              <MetricsPanel title="Por día de la semana" icon={Clock}>
                {operationalCharts && operational ? (
                  <OrdersByWeekdayChart data={operational.orders_by_weekday} />
                ) : (
                  <ChartSkeleton loading={loadingCharts} />
                )}
              </MetricsPanel>
              <MetricsPanel title="Histograma tiempos de entrega" icon={Timer}>
                {operationalCharts && operational ? (
                  <BucketBarChart data={operational.delivery_minutes_histogram} emptyMessage="Sin datos de tiempos en el período" variant="duration" />
                ) : (
                  <ChartSkeleton loading={loadingCharts} />
                )}
              </MetricsPanel>
              <MetricsPanel title="Distancia desde el local" icon={MapPin}>
                {operationalCharts && operational ? (
                  <BucketBarChart data={operational.distance_buckets} emptyMessage="Sin coordenadas de destino en el período" variant="distance" />
                ) : (
                  <ChartSkeleton loading={loadingCharts} />
                )}
              </MetricsPanel>
            </div>
          </MetricsSection>

          <MetricsSection
            title="Costo del pool"
            description="Honorarios del período y equidad de uso vs costo."
            collapsible
            defaultOpen={false}
            loading={loadingFinancial && !financial}
          >
            {financial ? (
              <>
                <MetricGrid cols="four">
                  <MetricCard icon={Wallet} label="Costo del período" value={formatMoney(financial.total_cost)} />
                  <MetricCard
                    icon={Package}
                    label="Costo por entrega"
                    value={formatMoney(financial.cost_per_delivery)}
                    hint={formatDelta(financial.cost_per_delivery, financial.previous_cost_per_delivery) ?? undefined}
                  />
                  <MetricCard icon={BarChart3} label="Uso del pool" value={formatPct(financial.pool_share_pct)} />
                  <MetricCard icon={TrendingUp} label="Participación en costo" value={formatPct(financial.cost_share_pct)} />
                </MetricGrid>
                {financial.fairness_hint ? (
                  <MetricsCallout>{financial.fairness_hint}</MetricsCallout>
                ) : null}
              </>
            ) : null}
            <Button variant="outline" size="sm" asChild>
              <Link href="/liquidaciones">Ver liquidaciones</Link>
            </Button>
          </MetricsSection>

          {showCashSection ? (
            <MetricsSection
              title="Efectivo"
              description="Cobros, rendiciones y saldo neto del período."
              collapsible
              defaultOpen={false}
              loading={loadingCash && !cash}
            >
              {cash ? (
                <MetricGrid cols="four">
                  <MetricCard icon={Wallet} label="Cobrado en mis pedidos" value={formatMoney(cash.cash_collected)} />
                  <MetricCard icon={Wallet} label="Rendido confirmado" value={formatMoney(cash.cash_settled)} />
                  <MetricCard icon={TrendingUp} label="Saldo neto" value={formatMoney(cash.net_balance)} />
                  <MetricCard icon={Package} label="Rendiciones pendientes" value={cash.pending_settlements_count} />
                </MetricGrid>
              ) : null}
            </MetricsSection>
          ) : null}

          <MetricsSection title="Resumen del servicio" loading={loadingTrust && !trust}>
            {trust ? (
              <MetricGrid cols="three">
                <MetricCard icon={Users} label="Motos en turno ahora" value={trust.riders_on_shift_now} />
                <MetricCard icon={BarChart3} label="Cobertura en horario pico" value={formatPct(trust.peak_hour_coverage_pct)} />
                <MetricCard
                  icon={Clock}
                  label="Tendencia tiempos de asignación"
                  value={<TrendBadge trend={trust.assignment_time_trend} />}
                />
              </MetricGrid>
            ) : null}
          </MetricsSection>

          <div className="flex flex-wrap gap-2 text-sm">
            <Button variant="outline" size="sm" asChild>
              <Link href="/orders/history">Ver historial de pedidos</Link>
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

function ChartSkeleton({ loading = true, tall = false }: { loading?: boolean; tall?: boolean }) {
  if (!loading) return null
  return <Skeleton className={cn("w-full rounded-lg", tall ? "h-32" : "h-48")} />
}

function MetricsPanel({
  title,
  icon,
  children,
}: {
  title: string
  icon: ComponentType<{ className?: string }>
  children: ReactNode
}) {
  return (
    <div className={cn(commercePanelClass, "flex flex-col")}>
      <div className={cn("shrink-0", commercePanelHeaderClass)}>
        <CommercePanelTitle icon={icon} title={title} />
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </div>
  )
}

function TimeStat({
  label,
  avg,
  median,
  hint,
}: {
  label: string
  avg: number | null
  median: number | null
  hint?: string
}) {
  return (
    <div className="flex h-full min-h-[5.5rem] flex-col justify-between rounded-xl border border-border/60 bg-muted/20 px-3.5 py-3">
      <p className="text-[10px] font-semibold uppercase leading-snug tracking-wide text-muted-foreground">{label}</p>
      <div>
        <p className="text-lg font-bold tabular-nums leading-tight text-foreground">
          {formatMinutes(avg)} · med {formatMinutes(median)}
        </p>
        {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  )
}
