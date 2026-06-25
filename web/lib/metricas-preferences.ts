import type { MetricsPeriod } from "@/lib/metrics-api"

const STORAGE_KEY = "metricas:prefs:v1"

type StoredPrefs = {
  period?: MetricsPeriod
  poolId?: number
}

export function getStoredMetricsPeriod(): MetricsPeriod {
  if (typeof window === "undefined") return "7d"
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return "7d"
    const parsed = JSON.parse(raw) as StoredPrefs
    if (parsed.period === "30d" || parsed.period === "liquidation") {
      return parsed.period
    }
    return "7d"
  } catch {
    return "7d"
  }
}

export function setStoredMetricsPeriod(period: MetricsPeriod) {
  if (typeof window === "undefined") return
  const current = readPrefs()
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...current, period } satisfies StoredPrefs))
}

export function getStoredMetricsPoolId(): number | null {
  if (typeof window === "undefined") return null
  try {
    const parsed = readPrefs()
    return typeof parsed.poolId === "number" ? parsed.poolId : null
  } catch {
    return null
  }
}

export function setStoredMetricsPoolId(poolId: number | null) {
  if (typeof window === "undefined") return
  const current = readPrefs()
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...current, poolId: poolId ?? undefined } satisfies StoredPrefs),
  )
}

function readPrefs(): StoredPrefs {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return {}
  return JSON.parse(raw) as StoredPrefs
}
