"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { CommercePageFrame } from "@/components/commerce/CommercePageFrame"
import { PoolMetricsDashboard } from "@/components/metrics/PoolMetricsDashboard"
import {
  loadPoolMetricsProgressive,
  mergeBusinessMetrics,
  type BusinessOperationalMetrics,
  type MetricsPeriod,
  type PoolHealthMetrics,
  type PoolMetricsResponse,
} from "@/lib/metrics-api"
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
  const [periodInfo, setPeriodInfo] = useState<PoolMetricsResponse["period"] | null>(null)
  const [businessSummary, setBusinessSummary] = useState<BusinessOperationalMetrics | null>(null)
  const [businessCharts, setBusinessCharts] = useState<BusinessOperationalMetrics | null>(null)
  const [poolMetrics, setPoolMetrics] = useState<PoolHealthMetrics | null>(null)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [loadingCharts, setLoadingCharts] = useState(false)
  const [loadingPool, setLoadingPool] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cancelLoadRef = useRef<(() => void) | undefined>(undefined)

  const poolId = useMemo(() => {
    const business = businesses.find((b) => b.id === selectedBusinessId)
    return business?.pool_id ?? null
  }, [businesses, selectedBusinessId])

  const business = useMemo(
    () => mergeBusinessMetrics(businessSummary, businessCharts),
    [businessCharts, businessSummary],
  )

  const loading = loadingSummary || loadingCharts || loadingPool

  useEffect(() => {
    setPeriod(getStoredMetricsPeriod())
  }, [])

  const loadMetrics = useCallback(() => {
    cancelLoadRef.current?.()

    if (poolId == null || selectedBusinessId <= 0) {
      setPeriodInfo(null)
      setBusinessSummary(null)
      setBusinessCharts(null)
      setPoolMetrics(null)
      setLoadingSummary(false)
      setLoadingCharts(false)
      setLoadingPool(false)
      setError(null)
      return () => undefined
    }

    setPeriodInfo(null)
    setBusinessSummary(null)
    setBusinessCharts(null)
    setPoolMetrics(null)
    setLoadingSummary(true)
    setLoadingCharts(true)
    setLoadingPool(true)
    setError(null)

    const cancel = loadPoolMetricsProgressive(authFetch, poolId, selectedBusinessId, period, {
      onPeriod: (data) => {
        flushSync(() => setPeriodInfo(data))
      },
      onSummary: (data) => {
        flushSync(() => {
          setBusinessSummary(data)
          setLoadingSummary(false)
        })
      },
      onCharts: (data) => {
        flushSync(() => {
          setBusinessCharts(data)
          setLoadingCharts(false)
        })
      },
      onPool: (data) => {
        flushSync(() => {
          setPoolMetrics(data)
          setLoadingPool(false)
        })
      },
      onError: (message) => {
        setError(message)
        setLoadingSummary(false)
        setLoadingCharts(false)
        setLoadingPool(false)
      },
    })
    cancelLoadRef.current = cancel
    return cancel
  }, [authFetch, period, poolId, selectedBusinessId])

  useEffect(() => {
    cancelLoadRef.current = loadMetrics()
    return () => {
      cancelLoadRef.current?.()
    }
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
        business={business}
        businessSummary={businessSummary}
        businessCharts={businessCharts}
        pool={poolMetrics}
        periodInfo={periodInfo}
        loading={loading}
        loadingSummary={loadingSummary}
        loadingCharts={loadingCharts}
        loadingPool={loadingPool}
        error={error}
        period={period}
        onPeriodChange={handlePeriodChange}
        onRefresh={() => {
          cancelLoadRef.current = loadMetrics()
        }}
        poolId={poolId}
      />
    </CommercePageFrame>
  )
}
