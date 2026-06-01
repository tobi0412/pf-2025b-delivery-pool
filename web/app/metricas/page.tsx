"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { CommercePageFrame } from "@/components/commerce/CommercePageFrame"
import { PoolMetricsDashboard } from "@/components/metrics/PoolMetricsDashboard"
import { fetchPoolMetrics, type MetricsPeriod, type PoolMetricsResponse } from "@/lib/metrics-api"
import {
  getStoredMetricsPeriod,
  setStoredMetricsPeriod,
} from "@/lib/metricas-preferences"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"

export default function MetricasPage() {
  const {
    loading: shellLoading,
    userEmail,
    businesses,
    selectedBusinessId,
    setSelectedBusinessId,
    handleSignOut,
    authFetch,
  } = useCommerceAppShell()

  const [period, setPeriod] = useState<MetricsPeriod>("7d")
  const [metrics, setMetrics] = useState<PoolMetricsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const poolId = useMemo(() => {
    const business = businesses.find((b) => b.id === selectedBusinessId)
    return business?.pool_id ?? null
  }, [businesses, selectedBusinessId])

  useEffect(() => {
    setPeriod(getStoredMetricsPeriod())
  }, [])

  const loadMetrics = useCallback(async () => {
    if (poolId == null || selectedBusinessId <= 0) {
      setMetrics(null)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const data = await fetchPoolMetrics(authFetch, poolId, selectedBusinessId, period)
      setMetrics(data)
    } catch (e) {
      setMetrics(null)
      setError(e instanceof Error ? e.message : "No se pudieron cargar las métricas")
    } finally {
      setLoading(false)
    }
  }, [authFetch, period, poolId, selectedBusinessId])

  useEffect(() => {
    void loadMetrics()
  }, [loadMetrics])

  const handlePeriodChange = (next: MetricsPeriod) => {
    setPeriod(next)
    setStoredMetricsPeriod(next)
  }

  if (shellLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted/30 to-background">
        <p className="text-sm text-muted-foreground">Cargando…</p>
      </div>
    )
  }

  return (
    <CommercePageFrame
      email={userEmail}
      businesses={businesses}
      selectedBusinessId={selectedBusinessId}
      onBusinessChange={setSelectedBusinessId}
      onSignOut={handleSignOut}
      maxWidth="6xl"
    >
      <PoolMetricsDashboard
        metrics={metrics}
        loading={loading}
        error={error}
        period={period}
        onPeriodChange={handlePeriodChange}
        onRefresh={() => void loadMetrics()}
        poolId={poolId}
      />
    </CommercePageFrame>
  )
}
