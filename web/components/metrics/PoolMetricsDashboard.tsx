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
  RefreshCw,
  ShieldAlert,
  Timer,
  TrendingUp,
  Users,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  BucketBarChart,
  OrdersByDayChart,
  OrdersByHourChart,
  OrdersByWeekdayChart,
} from "@/components/metrics/MetricsCharts"
import {
  CommerceAlert,
  CommerceHero,
  CommerceInfoRow,
  CommercePanelTitle,
  CommerceStat,
  commercePanelClass,
  commercePanelHeaderClass,
} from "@/components/commerce/commerce-ui"
import type { MetricsPeriod, PoolMetricsResponse } from "@/lib/metrics-api"
import {
  formatDelta,
  formatMinutes,
  formatMoney,
  formatPct,
  formatPeriodRange,
} from "@/lib/metrics-api"
import { cn } from "@/lib/utils"

type Props = {
  metrics: PoolMetricsResponse | null
  loading: boolean
  error: string | null
  period: MetricsPeriod
  onPeriodChange: (period: MetricsPeriod) => void
  onRefresh: () => void
  poolId: number | null
}

const PERIOD_OPTIONS: { id: MetricsPeriod; label: string }[] = [
  { id: "7d", label: "7 días" },
  { id: "30d", label: "30 días" },
  { id: "liquidation", label: "Liquidación" },
]

export function PoolMetricsDashboard({
  metrics,
  loading,
  error,
  period,
  onPeriodChange,
  onRefresh,
  poolId,
}: Props) {
  const business = metrics?.business
  const pool = metrics?.pool

  return (
    <div className="space-y-6">
      <CommerceHero
        eyebrow="Cooperativa"
        title="Métricas"
        description="Tu comercio en el pool: rendimiento operativo y salud de la flota."
        actions={
          <Button type="button" variant="outline" size="sm" className="gap-2" onClick={onRefresh}>
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Actualizar
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/20 p-1">
        {PERIOD_OPTIONS.map((option) => (
          <Button
            key={option.id}
            type="button"
            size="sm"
            variant={period === option.id ? "default" : "ghost"}
            onClick={() => onPeriodChange(option.id)}
          >
            {option.label}
          </Button>
        ))}
        {metrics?.period ? (
          <span className="ml-auto px-2 text-xs text-muted-foreground">
            {formatPeriodRange(metrics.period.start, metrics.period.end)}
          </span>
        ) : null}
      </div>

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
      ) : loading && !metrics ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">Cargando métricas…</Card>
      ) : business && pool ? (
        <>
          <section className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Tu comercio
            </h2>
            <div className="flex flex-wrap gap-3">
              <CommerceStat
                icon={Package}
                label="Entregados"
                value={business.delivered_count}
                hint={formatDelta(business.delivered_count, business.previous_delivered_count) ?? undefined}
              />
              <CommerceStat
                icon={Ban}
                label="Cancelados"
                value={business.cancelled_count}
              />
              <CommerceStat
                icon={TrendingUp}
                label="Tasa de éxito"
                value={formatPct(business.success_rate)}
                hint={
                  formatDelta(business.success_rate, business.previous_success_rate) ?? undefined
                }
              />
              <CommerceStat
                icon={Timer}
                label={`Asignados < ${business.assignment_threshold_minutes} min`}
                value={formatPct(business.assigned_within_threshold_pct)}
              />
              <CommerceStat
                icon={BarChart3}
                label="Uso del pool"
                value={formatPct(business.pool_share_pct)}
                hint={`${business.delivered_count} / ${business.pool_delivered_count} entregas`}
              />
              <CommerceStat
                icon={MapPin}
                label="Geocode fallido"
                value={business.geocode_failed_count}
              />
            </div>
          </section>

          <div className="grid gap-4 xl:grid-cols-2">
            <MetricsPanel title="Pedidos por día" icon={BarChart3}>
              <OrdersByDayChart data={business.orders_by_day} />
            </MetricsPanel>
            <MetricsPanel title="Tiempos de entrega" icon={Clock}>
              <div className="grid gap-3 sm:grid-cols-2">
                <TimeStat label="Asignación (prom / med)" avg={business.avg_assignment_minutes} median={business.median_assignment_minutes} />
                <TimeStat label="Retiro (prom / med)" avg={business.avg_pickup_minutes} median={business.median_pickup_minutes} />
                <TimeStat
                  label="Entrega total (prom / med)"
                  avg={business.avg_total_delivery_minutes}
                  median={business.median_total_delivery_minutes}
                  hint={formatDelta(
                    business.avg_total_delivery_minutes,
                    business.previous_avg_total_delivery_minutes,
                  ) ?? undefined}
                />
              </div>
            </MetricsPanel>
            <MetricsPanel title="Por franja horaria" icon={Clock}>
              <OrdersByHourChart data={business.orders_by_hour} />
            </MetricsPanel>
            <MetricsPanel title="Por día de la semana" icon={Clock}>
              <OrdersByWeekdayChart data={business.orders_by_weekday} />
            </MetricsPanel>
            <MetricsPanel title="Histograma tiempos de entrega" icon={Timer}>
              <BucketBarChart
                data={business.delivery_minutes_histogram}
                emptyMessage="Sin datos de tiempos en el período"
                variant="duration"
              />
            </MetricsPanel>
            <MetricsPanel title="Distancia desde el local" icon={MapPin}>
              <BucketBarChart
                data={business.distance_buckets}
                emptyMessage="Sin coordenadas de destino en el período"
                variant="distance"
              />
            </MetricsPanel>
          </div>

          <section className={cn(commercePanelClass)}>
            <div className={commercePanelHeaderClass}>
              <CommercePanelTitle
                icon={ShieldAlert}
                title="Salud del pool"
                subtitle="Indicadores cooperativos del período seleccionado"
              />
            </div>
            <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3 sm:p-6">
              <CommerceInfoRow
                icon={Package}
                label="Entregas del pool"
                value={`${pool.delivered_count} entregados · ${pool.cancelled_count} cancelados`}
              />
              <CommerceInfoRow
                icon={Users}
                label="Turnos cumplidos"
                value={`${formatPct(pool.shift_completion_rate)} (${pool.shift_completed_count}/${pool.shift_reserved_count})`}
              />
              <CommerceInfoRow
                icon={Ban}
                label="Repartidores bloqueados (efectivo)"
                value={String(pool.riders_cash_blocked_count)}
              />
              <CommerceInfoRow
                icon={RefreshCw}
                label="Abandonos / reasignaciones"
                value={`${pool.orders_abandoned_count} abandonos · ${pool.orders_reassigned_count} reasignaciones`}
              />
              <CommerceInfoRow
                icon={ShieldAlert}
                label="Penalizaciones del período"
                value={formatMoney(pool.penalties_total)}
              />
              <CommerceInfoRow
                icon={Timer}
                label="Espera READY (optimizador)"
                value={`p50 ${formatMinutes(pool.planning_wait_p50_minutes)} · p95 ${formatMinutes(pool.planning_wait_p95_minutes)}`}
              />
            </div>
            {pool.planning_runs_in_period > 0 ? (
              <p className="border-t border-border/60 px-5 pb-4 text-xs text-muted-foreground sm:px-6">
                Promedio de {pool.planning_runs_in_period}{" "}
                {pool.planning_runs_in_period === 1 ? "corrida" : "corridas"} del optimizador en el período
                {pool.planning_snapshot_at
                  ? ` (última ${new Date(pool.planning_snapshot_at).toLocaleString("es-AR")})`
                  : ""}
                .
              </p>
            ) : pool.planning_snapshot_at ? (
              <p className="border-t border-border/60 px-5 pb-4 text-xs text-muted-foreground sm:px-6">
                Espera READY según última corrida del optimizador (
                {new Date(pool.planning_snapshot_at).toLocaleString("es-AR")}). El histórico del período se
                acumula a partir de las próximas corridas.
              </p>
            ) : null}
          </section>

          <div className="flex flex-wrap gap-2 text-sm">
            <Button variant="outline" size="sm" asChild>
              <Link href="/orders/history">Ver historial de pedidos</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/liquidaciones">Ver liquidaciones</Link>
            </Button>
          </div>
        </>
      ) : null}
    </div>
  )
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
    <div className="rounded-xl border border-border/60 bg-muted/20 px-3.5 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-foreground">
        {formatMinutes(avg)} · med {formatMinutes(median)}
      </p>
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  )
}
