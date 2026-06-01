import type { MetricsPeriod } from "@/lib/metrics-api"

const STORAGE_KEY = "metricas:prefs:v1"

type StoredPrefs = {
  period?: MetricsPeriod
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
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ period } satisfies StoredPrefs))
}
