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

export type MetricsPeriodInfo = {
  type: MetricsPeriod | string
  start: string
  end: string
  liquidation_id: number | null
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
  cancelled_before_assignment_count: number
  cancelled_after_assignment_count: number
  peak_hour_coverage_pct: number | null
}

export type BusinessFinancialMetrics = {
  business_id: number
  total_cost: number
  cost_per_delivery: number | null
  delivered_count: number
  pool_share_pct: number | null
  cost_share_pct: number | null
  previous_cost_per_delivery: number | null
  fairness_hint: string | null
}

export type BusinessCashMetrics = {
  business_id: number
  cash_collected: number
  cash_settled: number
  net_balance: number
  pending_settlements_count: number
  has_cash_activity: boolean
}

export type BusinessTrustMetrics = {
  riders_on_shift_now: number
  riders_active_in_pool: number
  peak_hour_coverage_pct: number | null
  assignment_time_trend: string | null
}

export type BusinessMetricsResponse = {
  period: MetricsPeriodInfo
  operational: BusinessOperationalMetrics | null
  financial: BusinessFinancialMetrics | null
  cash: BusinessCashMetrics | null
  trust: BusinessTrustMetrics | null
}

export type BusinessQualityRow = {
  business_id: number
  business_name: string
  delivered_count: number
  cancelled_count: number
  success_rate: number | null
  avg_total_delivery_minutes: number | null
  orders_abandoned_count: number
  geocode_failed_count: number
}

export type BusinessEquityRow = {
  business_id: number
  business_name: string
  delivered_count: number
  usage_share_pct: number | null
  total_cost: number
  cost_share_pct: number | null
}

export type PoolAdminOperationsMetrics = {
  delivered_count: number
  cancelled_count: number
  success_rate: number | null
  ready_backlog_count: number
  planning_wait_p50_minutes: number | null
  planning_wait_p95_minutes: number | null
  orders_by_hour: HourlyCount[]
  geocode_failed_count: number
}

export type PoolAdminCapacityMetrics = {
  shift_reserved_count: number
  shift_completed_count: number
  shift_completion_rate: number | null
  shift_no_show_count: number
  riders_active_count: number
  riders_cash_blocked_count: number
  riders_on_shift_now: number
  orders_per_active_rider: number | null
}

export type PoolAdminQualityMetrics = {
  businesses: BusinessQualityRow[]
}

export type PoolAdminEquityMetrics = {
  businesses: BusinessEquityRow[]
  top_business_usage_share_pct: number | null
  pool_delivered_count: number
}

export type PoolAdminFinancialMetrics = {
  pool_total_cost: number
  penalties_total: number
  cash_collected_total: number
  cash_settled_total: number
  pending_daily_compensation_cycles: number
  riders_cash_blocked_count: number
  business_balances: BusinessEquityRow[]
}

export type PoolAdminGovernanceMetrics = {
  join_requests_pending: number
  join_requests_accepted: number
  join_requests_rejected: number
  businesses_count: number
  riders_count: number
  max_businesses: number | null
  max_riders: number | null
  pool_removals_operational: number
  pool_removals_fraud: number
  orders_outside_radius_count: number
}

export type PoolAdminMetricsResponse = {
  period: MetricsPeriodInfo
  operations: PoolAdminOperationsMetrics | null
  capacity: PoolAdminCapacityMetrics | null
  quality: PoolAdminQualityMetrics | null
  equity: PoolAdminEquityMetrics | null
  financial: PoolAdminFinancialMetrics | null
  governance: PoolAdminGovernanceMetrics | null
}

/** @deprecated legacy combined response */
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

/** @deprecated legacy combined response */
export type PoolMetricsResponse = {
  period: MetricsPeriodInfo
  business: BusinessOperationalMetrics
  pool: PoolHealthMetrics
}

export type AuthFetch = (path: string, init?: RequestInit) => Promise<Response>

export type BusinessMetricsPart = "summary" | "charts" | "financial" | "cash" | "trust"
export type AdminMetricsPart = "operations" | "capacity" | "quality" | "equity" | "financial" | "governance"

function metricsQueryParams(
  period: MetricsPeriod,
  liquidationId?: number | null,
  part?: string,
  businessId?: number,
): URLSearchParams {
  const params = new URLSearchParams({ period })
  if (businessId != null) {
    params.set("business_id", String(businessId))
  }
  if (period === "liquidation" && liquidationId) {
    params.set("liquidation_id", String(liquidationId))
  }
  if (part) {
    params.set("part", part)
  }
  return params
}

export async function fetchBusinessMetricsPart(
  authFetch: AuthFetch,
  poolId: number,
  businessId: number,
  period: MetricsPeriod,
  part: BusinessMetricsPart,
  liquidationId?: number | null,
): Promise<BusinessMetricsResponse> {
  const params = metricsQueryParams(period, liquidationId, part, businessId)
  const res = await authFetch(`/api/pools/${poolId}/metrics/business?${params}`)
  if (!res.ok) {
    throw new Error((await res.text()) || `Error ${res.status}`)
  }
  return res.json()
}

export async function fetchAdminMetricsPart(
  authFetch: AuthFetch,
  poolId: number,
  period: MetricsPeriod,
  part: AdminMetricsPart,
  liquidationId?: number | null,
): Promise<PoolAdminMetricsResponse> {
  const params = metricsQueryParams(period, liquidationId, part)
  const res = await authFetch(`/api/pools/${poolId}/metrics/admin?${params}`)
  if (!res.ok) {
    throw new Error((await res.text()) || `Error ${res.status}`)
  }
  return res.json()
}

export function mergeBusinessOperational(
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

export function loadBusinessMetricsProgressive(
  authFetch: AuthFetch,
  poolId: number,
  businessId: number,
  period: MetricsPeriod,
  handlers: {
    onPeriod: (period: MetricsPeriodInfo) => void
    onSummary: (operational: BusinessOperationalMetrics) => void
    onCharts: (operational: BusinessOperationalMetrics) => void
    onFinancial: (financial: BusinessFinancialMetrics) => void
    onCash: (cash: BusinessCashMetrics) => void
    onTrust: (trust: BusinessTrustMetrics) => void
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
      const summaryData = await fetchBusinessMetricsPart(
        authFetch,
        poolId,
        businessId,
        period,
        "summary",
        liquidationId,
      )
      if (cancelled) return
      handlers.onPeriod(summaryData.period)
      if (summaryData.operational) handlers.onSummary(summaryData.operational)

      await Promise.all([
        fetchBusinessMetricsPart(authFetch, poolId, businessId, period, "charts", liquidationId).then(
          (data) => {
            if (cancelled) return
            if (data.operational) handlers.onCharts(data.operational)
          },
        ),
        fetchBusinessMetricsPart(authFetch, poolId, businessId, period, "financial", liquidationId).then(
          (data) => {
            if (cancelled) return
            if (data.financial) handlers.onFinancial(data.financial)
          },
        ),
        fetchBusinessMetricsPart(authFetch, poolId, businessId, period, "cash", liquidationId).then(
          (data) => {
            if (cancelled) return
            if (data.cash) handlers.onCash(data.cash)
          },
        ),
        fetchBusinessMetricsPart(authFetch, poolId, businessId, period, "trust", liquidationId).then(
          (data) => {
            if (cancelled) return
            if (data.trust) handlers.onTrust(data.trust)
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

export function loadAdminMetricsProgressive(
  authFetch: AuthFetch,
  poolId: number,
  period: MetricsPeriod,
  handlers: {
    onPeriod: (period: MetricsPeriodInfo) => void
    onOperations: (operations: PoolAdminOperationsMetrics) => void
    onCapacity: (capacity: PoolAdminCapacityMetrics) => void
    onQuality: (quality: PoolAdminQualityMetrics) => void
    onEquity: (equity: PoolAdminEquityMetrics) => void
    onFinancial: (financial: PoolAdminFinancialMetrics) => void
    onGovernance: (governance: PoolAdminGovernanceMetrics) => void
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
      const opsData = await fetchAdminMetricsPart(authFetch, poolId, period, "operations", liquidationId)
      if (cancelled) return
      handlers.onPeriod(opsData.period)
      if (opsData.operations) handlers.onOperations(opsData.operations)

      await Promise.all(
        (
          [
            ["capacity", handlers.onCapacity] as const,
            ["quality", handlers.onQuality] as const,
            ["equity", handlers.onEquity] as const,
            ["financial", handlers.onFinancial] as const,
            ["governance", handlers.onGovernance] as const,
          ] as const
        ).map(([part, handler]) =>
          fetchAdminMetricsPart(authFetch, poolId, period, part, liquidationId).then((data) => {
            if (cancelled) return
            const value = data[part]
            if (value) handler(value as never)
          }),
        ),
      )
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

/** Hint legible para el tiempo de espera en cola cuando hay presión (sin jerga estadística). */
export function formatPlanningWaitSlowHint(slowMinutes: number | null | undefined): string | undefined {
  if (slowMinutes == null) return undefined
  return `En casos lentos: ${formatMinutes(slowMinutes)}`
}

export const METRICS_PLANNING_WAIT = {
  typicalLabel: "Espera habitual",
  slowLabel: "Espera en casos lentos",
} as const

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

/** @deprecated use mergeBusinessOperational */
export function mergeBusinessMetrics(
  summary: BusinessOperationalMetrics | null,
  charts: BusinessOperationalMetrics | null,
): BusinessOperationalMetrics | null {
  return mergeBusinessOperational(summary, charts)
}

/** @deprecated use fetchBusinessMetricsPart */
export async function fetchPoolMetricsPart(
  authFetch: AuthFetch,
  poolId: number,
  businessId: number,
  period: MetricsPeriod,
  part: "summary" | "charts" | "pool",
  liquidationId?: number | null,
): Promise<{ period: MetricsPeriodInfo; business: BusinessOperationalMetrics | null; pool: PoolHealthMetrics | null }> {
  if (part === "pool") {
    const params = metricsQueryParams(period, liquidationId, "pool", businessId)
    const res = await authFetch(`/api/pools/${poolId}/metrics?${params}`)
    if (!res.ok) throw new Error((await res.text()) || `Error ${res.status}`)
    return res.json()
  }
  const mappedPart = part === "summary" || part === "charts" ? part : "summary"
  const data = await fetchBusinessMetricsPart(authFetch, poolId, businessId, period, mappedPart, liquidationId)
  return { period: data.period, business: data.operational, pool: null }
}

/** @deprecated */
export async function fetchPoolMetrics(
  authFetch: AuthFetch,
  poolId: number,
  businessId: number,
  period: MetricsPeriod,
  liquidationId?: number | null,
): Promise<PoolMetricsResponse> {
  const params = metricsQueryParams(period, liquidationId, undefined, businessId)
  const res = await authFetch(`/api/pools/${poolId}/metrics?${params}`)
  if (!res.ok) throw new Error((await res.text()) || `Error ${res.status}`)
  return res.json()
}

/** @deprecated use loadBusinessMetricsProgressive */
export function loadPoolMetricsProgressive(
  authFetch: AuthFetch,
  poolId: number,
  businessId: number,
  period: MetricsPeriod,
  handlers: {
    onPeriod: (period: MetricsPeriodInfo) => void
    onSummary: (business: BusinessOperationalMetrics) => void
    onCharts: (business: BusinessOperationalMetrics) => void
    onPool: (pool: PoolHealthMetrics) => void
    onError: (message: string) => void
  },
  liquidationId?: number | null,
): () => void {
  return loadBusinessMetricsProgressive(
    authFetch,
    poolId,
    businessId,
    period,
    {
      onPeriod: handlers.onPeriod,
      onSummary: handlers.onSummary,
      onCharts: handlers.onCharts,
      onFinancial: () => undefined,
      onCash: () => undefined,
      onTrust: () => undefined,
      onError: handlers.onError,
    },
    liquidationId,
  )
}
