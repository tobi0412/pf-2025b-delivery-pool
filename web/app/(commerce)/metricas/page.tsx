"use client"

import { startTransition, useCallback, useEffect, useMemo, useReducer, useRef } from "react"
import { CommercePageFrame } from "@/components/commerce/CommercePageFrame"
import { AdminPoolMetricsDashboard } from "@/components/metrics/AdminPoolMetricsDashboard"
import { BusinessMetricsDashboard } from "@/components/metrics/BusinessMetricsDashboard"
import {
  loadAdminMetricsProgressive,
  loadBusinessMetricsProgressive,
  mergeBusinessOperational,
  type MetricsPeriod,
} from "@/lib/metrics-api"
import {
  getStoredMetricsPeriod,
  getStoredMetricsPoolId,
  setStoredMetricsPeriod,
  setStoredMetricsPoolId,
} from "@/lib/metricas-preferences"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"
import {
  createInitialMetricsDataState,
  initialMetricsUiState,
  metricsDataReducer,
  metricsUiReducer,
} from "./metricas-page-state"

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

  const [dataState, dispatchData] = useReducer(
    metricsDataReducer,
    getStoredMetricsPoolId(),
    createInitialMetricsDataState,
  )
  const [uiState, dispatchUi] = useReducer(metricsUiReducer, initialMetricsUiState)
  const cancelLoadRef = useRef<(() => void) | undefined>(undefined)

  const {
    period,
    adminPools,
    selectedPoolId,
    periodInfo,
    operationalSummary,
    operationalCharts,
    financial,
    cash,
    trust,
    operations,
    capacity,
    quality,
    equity,
    adminFinancial,
    governance,
  } = dataState

  const {
    loadingSummary,
    loadingCharts,
    loadingFinancial,
    loadingCash,
    loadingTrust,
    loadingOperations,
    loadingCapacity,
    loadingQuality,
    loadingEquity,
    loadingAdminFinancial,
    loadingGovernance,
    error,
  } = uiState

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
    dispatchData({ type: "set_period", period: getStoredMetricsPeriod() })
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
      const stored = getStoredMetricsPoolId()
      let nextSelected: number | null = null
      if (stored != null && options.some((p) => p.id === stored)) nextSelected = stored
      else if (selectedPoolId != null && options.some((p) => p.id === selectedPoolId)) nextSelected = selectedPoolId
      else nextSelected = options[0]?.id ?? null
      dispatchData({ type: "set_admin_pools", adminPools: options, selectedPoolId: nextSelected })
    })()
  }, [authFetch, role, selectedPoolId])

  const loadBusinessMetrics = useCallback(() => {
    if (businessPoolId == null || selectedBusinessId <= 0) {
      dispatchData({ type: "reset_business_data" })
      dispatchUi({ type: "reset_business_loading" })
      return () => undefined
    }

    dispatchData({ type: "reset_business_data" })
    dispatchUi({ type: "start_business_load" })

    const cancel = loadBusinessMetricsProgressive(
      authFetch,
      businessPoolId,
      selectedBusinessId,
      period,
      {
        onPeriod: (data) => startTransition(() => dispatchData({ type: "set_period_info", periodInfo: data })),
        onSummary: (data) =>
          startTransition(() => {
            dispatchData({ type: "set_operational_summary", operationalSummary: data })
            dispatchUi({ type: "set_loading_summary", loadingSummary: false })
          }),
        onCharts: (data) =>
          startTransition(() => {
            dispatchData({ type: "set_operational_charts", operationalCharts: data })
            dispatchUi({ type: "set_loading_charts", loadingCharts: false })
          }),
        onFinancial: (data) =>
          startTransition(() => {
            dispatchData({ type: "set_financial", financial: data })
            dispatchUi({ type: "set_loading_financial", loadingFinancial: false })
          }),
        onCash: (data) =>
          startTransition(() => {
            dispatchData({ type: "set_cash", cash: data })
            dispatchUi({ type: "set_loading_cash", loadingCash: false })
          }),
        onTrust: (data) =>
          startTransition(() => {
            dispatchData({ type: "set_trust", trust: data })
            dispatchUi({ type: "set_loading_trust", loadingTrust: false })
          }),
        onError: (message) => {
          dispatchUi({ type: "business_load_error", error: message })
        },
      },
    )
    return cancel
  }, [authFetch, businessPoolId, period, selectedBusinessId])

  const loadAdminMetrics = useCallback(() => {
    if (selectedPoolId == null) {
      dispatchData({ type: "reset_admin_data" })
      dispatchUi({ type: "reset_admin_loading" })
      return () => undefined
    }

    dispatchData({ type: "reset_admin_data" })
    dispatchUi({ type: "start_admin_load" })

    const cancel = loadAdminMetricsProgressive(authFetch, selectedPoolId, period, {
      onPeriod: (data) => startTransition(() => dispatchData({ type: "set_period_info", periodInfo: data })),
      onOperations: (data) =>
        startTransition(() => {
          dispatchData({ type: "set_operations", operations: data })
          dispatchUi({ type: "set_loading_operations", loadingOperations: false })
        }),
      onCapacity: (data) =>
        startTransition(() => {
          dispatchData({ type: "set_capacity", capacity: data })
          dispatchUi({ type: "set_loading_capacity", loadingCapacity: false })
        }),
      onQuality: (data) =>
        startTransition(() => {
          dispatchData({ type: "set_quality", quality: data })
          dispatchUi({ type: "set_loading_quality", loadingQuality: false })
        }),
      onEquity: (data) =>
        startTransition(() => {
          dispatchData({ type: "set_equity", equity: data })
          dispatchUi({ type: "set_loading_equity", loadingEquity: false })
        }),
      onFinancial: (data) =>
        startTransition(() => {
          dispatchData({ type: "set_admin_financial", adminFinancial: data })
          dispatchUi({ type: "set_loading_admin_financial", loadingAdminFinancial: false })
        }),
      onGovernance: (data) =>
        startTransition(() => {
          dispatchData({ type: "set_governance", governance: data })
          dispatchUi({ type: "set_loading_governance", loadingGovernance: false })
        }),
      onError: (message) => {
        dispatchUi({ type: "admin_load_error", error: message })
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
    dispatchData({ type: "set_period", period: next })
    setStoredMetricsPeriod(next)
  }

  const handlePoolChange = (poolId: number) => {
    dispatchData({ type: "set_selected_pool_id", selectedPoolId: poolId })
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
