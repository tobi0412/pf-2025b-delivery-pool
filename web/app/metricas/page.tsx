"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { CommercePageFrame } from "@/components/commerce/CommercePageFrame"
import { AdminPoolMetricsDashboard } from "@/components/metrics/AdminPoolMetricsDashboard"
import { BusinessMetricsDashboard } from "@/components/metrics/BusinessMetricsDashboard"
import {
  loadAdminMetricsProgressive,
  loadBusinessMetricsProgressive,
  mergeBusinessOperational,
  type BusinessCashMetrics,
  type BusinessFinancialMetrics,
  type BusinessOperationalMetrics,
  type BusinessTrustMetrics,
  type MetricsPeriod,
  type MetricsPeriodInfo,
  type PoolAdminCapacityMetrics,
  type PoolAdminEquityMetrics,
  type PoolAdminFinancialMetrics,
  type PoolAdminGovernanceMetrics,
  type PoolAdminOperationsMetrics,
  type PoolAdminQualityMetrics,
} from "@/lib/metrics-api"
import {
  getStoredMetricsPeriod,
  getStoredMetricsPoolId,
  setStoredMetricsPeriod,
  setStoredMetricsPoolId,
} from "@/lib/metricas-preferences"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"

type AdminPoolOption = { id: number; name: string }

export default function MetricasPage() {
  const {
    loading: shellLoading,
    role,
    userEmail,
    businesses,
    selectedBusinessId,
    setSelectedBusinessId,
    handleSignOut,
    authFetch,
  } = useCommerceAppShell()

  const [period, setPeriod] = useState<MetricsPeriod>("7d")
  const [adminPools, setAdminPools] = useState<AdminPoolOption[]>([])
  const [selectedPoolId, setSelectedPoolId] = useState<number | null>(() => getStoredMetricsPoolId())
  const [periodInfo, setPeriodInfo] = useState<MetricsPeriodInfo | null>(null)
  const [operationalSummary, setOperationalSummary] = useState<BusinessOperationalMetrics | null>(null)
  const [operationalCharts, setOperationalCharts] = useState<BusinessOperationalMetrics | null>(null)
  const [financial, setFinancial] = useState<BusinessFinancialMetrics | null>(null)
  const [cash, setCash] = useState<BusinessCashMetrics | null>(null)
  const [trust, setTrust] = useState<BusinessTrustMetrics | null>(null)
  const [operations, setOperations] = useState<PoolAdminOperationsMetrics | null>(null)
  const [capacity, setCapacity] = useState<PoolAdminCapacityMetrics | null>(null)
  const [quality, setQuality] = useState<PoolAdminQualityMetrics | null>(null)
  const [equity, setEquity] = useState<PoolAdminEquityMetrics | null>(null)
  const [adminFinancial, setAdminFinancial] = useState<PoolAdminFinancialMetrics | null>(null)
  const [governance, setGovernance] = useState<PoolAdminGovernanceMetrics | null>(null)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [loadingCharts, setLoadingCharts] = useState(false)
  const [loadingFinancial, setLoadingFinancial] = useState(false)
  const [loadingCash, setLoadingCash] = useState(false)
  const [loadingTrust, setLoadingTrust] = useState(false)
  const [loadingOperations, setLoadingOperations] = useState(false)
  const [loadingCapacity, setLoadingCapacity] = useState(false)
  const [loadingQuality, setLoadingQuality] = useState(false)
  const [loadingEquity, setLoadingEquity] = useState(false)
  const [loadingAdminFinancial, setLoadingAdminFinancial] = useState(false)
  const [loadingGovernance, setLoadingGovernance] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cancelLoadRef = useRef<(() => void) | undefined>(undefined)

  const businessPoolId = useMemo(() => {
    const business = businesses.find((b) => b.id === selectedBusinessId)
    return business?.pool_id ?? null
  }, [businesses, selectedBusinessId])

  const operational = useMemo(
    () => mergeBusinessOperational(operationalSummary, operationalCharts),
    [operationalCharts, operationalSummary],
  )

  const refreshing =
    loadingSummary ||
    loadingCharts ||
    loadingFinancial ||
    loadingCash ||
    loadingTrust ||
    loadingOperations ||
    loadingCapacity ||
    loadingQuality ||
    loadingEquity ||
    loadingAdminFinancial ||
    loadingGovernance

  useEffect(() => {
    setPeriod(getStoredMetricsPeriod())
  }, [])

  useEffect(() => {
    if (role !== "admin") return
    void (async () => {
      const res = await authFetch("/api/pools")
      if (!res.ok) return
      const pools: { id: number; name: string }[] = await res.json()
      const options = pools.map((pool) => ({
        id: pool.id,
        name: pool.name ?? `Pool #${pool.id}`,
      }))
      setAdminPools(options)
      setSelectedPoolId((prev) => {
        const stored = getStoredMetricsPoolId()
        if (stored != null && options.some((p) => p.id === stored)) return stored
        if (prev != null && options.some((p) => p.id === prev)) return prev
        return options[0]?.id ?? null
      })
    })()
  }, [authFetch, role])

  const resetBusinessState = () => {
    setPeriodInfo(null)
    setOperationalSummary(null)
    setOperationalCharts(null)
    setFinancial(null)
    setCash(null)
    setTrust(null)
  }

  const resetAdminState = () => {
    setPeriodInfo(null)
    setOperations(null)
    setCapacity(null)
    setQuality(null)
    setEquity(null)
    setAdminFinancial(null)
    setGovernance(null)
  }

  const loadBusinessMetrics = useCallback(() => {
    if (businessPoolId == null || selectedBusinessId <= 0) {
      resetBusinessState()
      setLoadingSummary(false)
      setLoadingCharts(false)
      setLoadingFinancial(false)
      setLoadingCash(false)
      setLoadingTrust(false)
      setError(null)
      return () => undefined
    }

    resetBusinessState()
    setLoadingSummary(true)
    setLoadingCharts(true)
    setLoadingFinancial(true)
    setLoadingCash(true)
    setLoadingTrust(true)
    setError(null)

    const cancel = loadBusinessMetricsProgressive(
      authFetch,
      businessPoolId,
      selectedBusinessId,
      period,
      {
        onPeriod: (data) => flushSync(() => setPeriodInfo(data)),
        onSummary: (data) =>
          flushSync(() => {
            setOperationalSummary(data)
            setLoadingSummary(false)
          }),
        onCharts: (data) =>
          flushSync(() => {
            setOperationalCharts(data)
            setLoadingCharts(false)
          }),
        onFinancial: (data) =>
          flushSync(() => {
            setFinancial(data)
            setLoadingFinancial(false)
          }),
        onCash: (data) =>
          flushSync(() => {
            setCash(data)
            setLoadingCash(false)
          }),
        onTrust: (data) =>
          flushSync(() => {
            setTrust(data)
            setLoadingTrust(false)
          }),
        onError: (message) => {
          setError(message)
          setLoadingSummary(false)
          setLoadingCharts(false)
          setLoadingFinancial(false)
          setLoadingCash(false)
          setLoadingTrust(false)
        },
      },
    )
    return cancel
  }, [authFetch, businessPoolId, period, selectedBusinessId])

  const loadAdminMetrics = useCallback(() => {
    if (selectedPoolId == null) {
      resetAdminState()
      setLoadingOperations(false)
      setLoadingCapacity(false)
      setLoadingQuality(false)
      setLoadingEquity(false)
      setLoadingAdminFinancial(false)
      setLoadingGovernance(false)
      setError(null)
      return () => undefined
    }

    resetAdminState()
    setLoadingOperations(true)
    setLoadingCapacity(true)
    setLoadingQuality(true)
    setLoadingEquity(true)
    setLoadingAdminFinancial(true)
    setLoadingGovernance(true)
    setError(null)

    const cancel = loadAdminMetricsProgressive(authFetch, selectedPoolId, period, {
      onPeriod: (data) => flushSync(() => setPeriodInfo(data)),
      onOperations: (data) =>
        flushSync(() => {
          setOperations(data)
          setLoadingOperations(false)
        }),
      onCapacity: (data) =>
        flushSync(() => {
          setCapacity(data)
          setLoadingCapacity(false)
        }),
      onQuality: (data) =>
        flushSync(() => {
          setQuality(data)
          setLoadingQuality(false)
        }),
      onEquity: (data) =>
        flushSync(() => {
          setEquity(data)
          setLoadingEquity(false)
        }),
      onFinancial: (data) =>
        flushSync(() => {
          setAdminFinancial(data)
          setLoadingAdminFinancial(false)
        }),
      onGovernance: (data) =>
        flushSync(() => {
          setGovernance(data)
          setLoadingGovernance(false)
        }),
      onError: (message) => {
        setError(message)
        setLoadingOperations(false)
        setLoadingCapacity(false)
        setLoadingQuality(false)
        setLoadingEquity(false)
        setLoadingAdminFinancial(false)
        setLoadingGovernance(false)
      },
    })
    return cancel
  }, [authFetch, period, selectedPoolId])

  useEffect(() => {
    cancelLoadRef.current?.()
    cancelLoadRef.current = role === "admin" ? loadAdminMetrics() : loadBusinessMetrics()
    return () => {
      cancelLoadRef.current?.()
    }
  }, [loadAdminMetrics, loadBusinessMetrics, role])

  const handlePeriodChange = (next: MetricsPeriod) => {
    setPeriod(next)
    setStoredMetricsPeriod(next)
  }

  const handlePoolChange = (poolId: number) => {
    setSelectedPoolId(poolId)
    setStoredMetricsPoolId(poolId)
  }

  const selectedAdminPool = useMemo(
    () => adminPools.find((pool) => pool.id === selectedPoolId) ?? null,
    [adminPools, selectedPoolId],
  )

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
      maxWidth={role === "admin" ? "7xl" : "6xl"}
      role={role}
    >
      {role === "admin" ? (
        <AdminPoolMetricsDashboard
          pools={adminPools}
          selectedPoolId={selectedPoolId}
          onPoolChange={handlePoolChange}
          poolName={selectedAdminPool?.name ?? null}
          operations={operations}
          capacity={capacity}
          quality={quality}
          equity={equity}
          financial={adminFinancial}
          governance={governance}
          periodInfo={periodInfo}
          loadingOperations={loadingOperations}
          loadingCapacity={loadingCapacity}
          loadingQuality={loadingQuality}
          loadingEquity={loadingEquity}
          loadingFinancial={loadingAdminFinancial}
          loadingGovernance={loadingGovernance}
          error={error}
          period={period}
          onPeriodChange={handlePeriodChange}
          onRefresh={() => {
            cancelLoadRef.current = loadAdminMetrics()
          }}
          refreshing={refreshing}
        />
      ) : (
        <BusinessMetricsDashboard
          operational={operational}
          operationalSummary={operationalSummary}
          operationalCharts={operationalCharts}
          financial={financial}
          cash={cash}
          trust={trust}
          periodInfo={periodInfo}
          loadingSummary={loadingSummary}
          loadingCharts={loadingCharts}
          loadingFinancial={loadingFinancial}
          loadingCash={loadingCash}
          loadingTrust={loadingTrust}
          error={error}
          period={period}
          onPeriodChange={handlePeriodChange}
          onRefresh={() => {
            cancelLoadRef.current = loadBusinessMetrics()
          }}
          refreshing={refreshing}
          poolId={businessPoolId}
        />
      )}
    </CommercePageFrame>
  )
}
