export type MetricsPeriod = "7d" | "30d" | "liquidation"

export type DailyCount = {
  date: string
  count: number
}

export type HourlyCount = {
  hour: number
  count: number
}

export type WeekdayCount = {
  weekday: number
  count: number
}

export type BucketCount = {
  label: string
  count: number
}

export type BusinessOperationalMetrics = {
  business_id: number
  delivered_count: number
  cancelled_count: number
  success_rate: number | null
  assigned_within_threshold_pct: number | null
  assignment_threshold_minutes: number
  avg_assignment_minutes: number | null
  median_assignment_minutes: number | null
  avg_pickup_minutes: number | null
  median_pickup_minutes: number | null
  avg_total_delivery_minutes: number | null
  median_total_delivery_minutes: number | null
  pool_delivered_count: number
  pool_share_pct: number | null
  geocode_failed_count: number
  orders_by_day: DailyCount[]
  orders_by_hour: HourlyCount[]
  orders_by_weekday: WeekdayCount[]
  delivery_minutes_histogram: BucketCount[]
  distance_buckets: BucketCount[]
  previous_delivered_count: number | null
  previous_success_rate: number | null
  previous_avg_total_delivery_minutes: number | null
}

export type PoolHealthMetrics = {
  delivered_count: number
  cancelled_count: number
  shift_reserved_count: number
  shift_completed_count: number
  shift_completion_rate: number | null
  riders_cash_blocked_count: number
  orders_abandoned_count: number
  orders_reassigned_count: number
  penalties_total: number
  planning_wait_p50_minutes: number | null
  planning_wait_p95_minutes: number | null
  planning_snapshot_at: string | null
  planning_runs_in_period: number
}

export type PoolMetricsResponse = {
  period: {
    type: MetricsPeriod | string
    start: string
    end: string
    liquidation_id: number | null
  }
  business: BusinessOperationalMetrics
  pool: PoolHealthMetrics
}

export type AuthFetch = (path: string, init?: RequestInit) => Promise<Response>

export type MetricsPart = "summary" | "charts" | "pool"

export type PoolMetricsPartialResponse = {
  period: PoolMetricsResponse["period"]
  business: BusinessOperationalMetrics | null
  pool: PoolHealthMetrics | null
}

export type ProgressiveMetricsState = {
  period: PoolMetricsResponse["period"] | null
  business: BusinessOperationalMetrics | null
  pool: PoolHealthMetrics | null
  loadingSummary: boolean
  loadingCharts: boolean
  loadingPool: boolean
  error: string | null
}

function metricsQueryParams(
  businessId: number,
  period: MetricsPeriod,
  liquidationId?: number | null,
  part?: MetricsPart,
): URLSearchParams {
  const params = new URLSearchParams({
    business_id: String(businessId),
    period,
  })
  if (period === "liquidation" && liquidationId) {
    params.set("liquidation_id", String(liquidationId))
  }
  if (part) {
    params.set("part", part)
  }
  return params
}

export async function fetchPoolMetricsPart(
  authFetch: AuthFetch,
  poolId: number,
  businessId: number,
  period: MetricsPeriod,
  part: MetricsPart,
  liquidationId?: number | null,
): Promise<PoolMetricsPartialResponse> {
  const params = metricsQueryParams(businessId, period, liquidationId, part)
  const res = await authFetch(`/api/pools/${poolId}/metrics?${params}`)
  if (!res.ok) {
    throw new Error((await res.text()) || `Error ${res.status}`)
  }
  return res.json()
}

export async function fetchPoolMetrics(
  authFetch: AuthFetch,
  poolId: number,
  businessId: number,
  period: MetricsPeriod,
  liquidationId?: number | null,
): Promise<PoolMetricsResponse> {
  const params = metricsQueryParams(businessId, period, liquidationId)
  const res = await authFetch(`/api/pools/${poolId}/metrics?${params}`)
  if (!res.ok) {
    throw new Error((await res.text()) || `Error ${res.status}`)
  }
  return res.json()
}

export function mergeBusinessMetrics(
  summary: BusinessOperationalMetrics | null,
  charts: BusinessOperationalMetrics | null,
): BusinessOperationalMetrics | null {
  if (!summary && !charts) return null
  const base = summary ?? charts
  if (!base) return null
  if (!charts) return summary
  if (!summary) return charts
  return {
    ...summary,
    avg_assignment_minutes: charts.avg_assignment_minutes,
    median_assignment_minutes: charts.median_assignment_minutes,
    avg_pickup_minutes: charts.avg_pickup_minutes,
    median_pickup_minutes: charts.median_pickup_minutes,
    avg_total_delivery_minutes: charts.avg_total_delivery_minutes,
    median_total_delivery_minutes: charts.median_total_delivery_minutes,
    orders_by_day: charts.orders_by_day,
    orders_by_hour: charts.orders_by_hour,
    orders_by_weekday: charts.orders_by_weekday,
    delivery_minutes_histogram: charts.delivery_minutes_histogram,
    distance_buckets: charts.distance_buckets,
    previous_avg_total_delivery_minutes: charts.previous_avg_total_delivery_minutes,
  }
}

export function mergeProgressiveMetrics(
  summary: BusinessOperationalMetrics | null,
  charts: BusinessOperationalMetrics | null,
  pool: PoolHealthMetrics | null,
  period: PoolMetricsResponse["period"] | null,
): PoolMetricsResponse | null {
  const business = mergeBusinessMetrics(summary, charts)
  if (!business || !pool || !period) return null
  return { period, business, pool }
}

export function loadPoolMetricsProgressive(
  authFetch: AuthFetch,
  poolId: number,
  businessId: number,
  period: MetricsPeriod,
  handlers: {
    onPeriod: (period: PoolMetricsResponse["period"]) => void
    onSummary: (business: BusinessOperationalMetrics) => void
    onCharts: (business: BusinessOperationalMetrics) => void
    onPool: (pool: PoolHealthMetrics) => void
    onError: (message: string) => void
  },
  liquidationId?: number | null,
): () => void {
  let cancelled = false
  let reportedError = false

  const handleError = (error: unknown) => {
    if (cancelled || reportedError) return
    reportedError = true
    handlers.onError(error instanceof Error ? error.message : "No se pudieron cargar las métricas")
  }

  void (async () => {
    try {
      const summaryData = await fetchPoolMetricsPart(
        authFetch,
        poolId,
        businessId,
        period,
        "summary",
        liquidationId,
      )
      if (cancelled) return
      handlers.onPeriod(summaryData.period)
      if (summaryData.business) handlers.onSummary(summaryData.business)

      await Promise.all([
        fetchPoolMetricsPart(authFetch, poolId, businessId, period, "charts", liquidationId).then(
          (data) => {
            if (cancelled) return
            if (data.period) handlers.onPeriod(data.period)
            if (data.business) handlers.onCharts(data.business)
          },
        ),
        fetchPoolMetricsPart(authFetch, poolId, businessId, period, "pool", liquidationId).then(
          (data) => {
            if (cancelled) return
            if (data.period) handlers.onPeriod(data.period)
            if (data.pool) handlers.onPool(data.pool)
          },
        ),
      ])
    } catch (error) {
      handleError(error)
    }
  })()

  return () => {
    cancelled = true
  }
}

export function formatPct(value: number | null | undefined): string {
  if (value == null) return "—"
  return `${Math.round(value * 100)}%`
}

export function formatMinutes(value: number | null | undefined): string {
  if (value == null) return "—"
  return `${value} min`
}

export function formatMoney(value: number | null | undefined): string {
  if (value == null) return "—"
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(value)
}

export function formatDelta(
  current: number | null | undefined,
  previous: number | null | undefined,
  suffix = "",
): string | null {
  if (current == null || previous == null || previous === 0) return null
  const delta = ((current - previous) / previous) * 100
  const sign = delta >= 0 ? "+" : ""
  return `${sign}${delta.toFixed(0)}% vs período anterior${suffix}`
}

export const WEEKDAY_LABELS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sa", "Do"]

export function formatPeriodRange(start: string, end: string): string {
  const from = new Date(start)
  const to = new Date(end)
  const opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" }
  return `${from.toLocaleDateString("es-AR", opts)} – ${to.toLocaleDateString("es-AR", { ...opts, year: "numeric" })}`
}
