import type {
  BusinessCashMetrics,
  BusinessFinancialMetrics,
  BusinessOperationalMetrics,
  BusinessTrustMetrics,
  MetricsPeriod,
  MetricsPeriodInfo,
  PoolAdminCapacityMetrics,
  PoolAdminEquityMetrics,
  PoolAdminFinancialMetrics,
  PoolAdminGovernanceMetrics,
  PoolAdminOperationsMetrics,
  PoolAdminQualityMetrics,
} from "@/lib/metrics-api"

export type AdminPoolOption = { id: number; name: string }

export type MetricsDataState = {
  period: MetricsPeriod
  adminPools: AdminPoolOption[]
  selectedPoolId: number | null
  periodInfo: MetricsPeriodInfo | null
  operationalSummary: BusinessOperationalMetrics | null
  operationalCharts: BusinessOperationalMetrics | null
  financial: BusinessFinancialMetrics | null
  cash: BusinessCashMetrics | null
  trust: BusinessTrustMetrics | null
  operations: PoolAdminOperationsMetrics | null
  capacity: PoolAdminCapacityMetrics | null
  quality: PoolAdminQualityMetrics | null
  equity: PoolAdminEquityMetrics | null
  adminFinancial: PoolAdminFinancialMetrics | null
  governance: PoolAdminGovernanceMetrics | null
}

export type MetricsUiState = {
  loadingSummary: boolean
  loadingCharts: boolean
  loadingFinancial: boolean
  loadingCash: boolean
  loadingTrust: boolean
  loadingOperations: boolean
  loadingCapacity: boolean
  loadingQuality: boolean
  loadingEquity: boolean
  loadingAdminFinancial: boolean
  loadingGovernance: boolean
  error: string | null
}

export type MetricsDataAction =
  | { type: "set_period"; period: MetricsPeriod }
  | { type: "set_admin_pools"; adminPools: AdminPoolOption[]; selectedPoolId: number | null }
  | { type: "set_selected_pool_id"; selectedPoolId: number | null }
  | { type: "reset_business_data" }
  | { type: "reset_admin_data" }
  | { type: "set_period_info"; periodInfo: MetricsPeriodInfo | null }
  | { type: "set_operational_summary"; operationalSummary: BusinessOperationalMetrics | null }
  | { type: "set_operational_charts"; operationalCharts: BusinessOperationalMetrics | null }
  | { type: "set_financial"; financial: BusinessFinancialMetrics | null }
  | { type: "set_cash"; cash: BusinessCashMetrics | null }
  | { type: "set_trust"; trust: BusinessTrustMetrics | null }
  | { type: "set_operations"; operations: PoolAdminOperationsMetrics | null }
  | { type: "set_capacity"; capacity: PoolAdminCapacityMetrics | null }
  | { type: "set_quality"; quality: PoolAdminQualityMetrics | null }
  | { type: "set_equity"; equity: PoolAdminEquityMetrics | null }
  | { type: "set_admin_financial"; adminFinancial: PoolAdminFinancialMetrics | null }
  | { type: "set_governance"; governance: PoolAdminGovernanceMetrics | null }

export type MetricsUiAction =
  | { type: "set_loading_summary"; loadingSummary: boolean }
  | { type: "set_loading_charts"; loadingCharts: boolean }
  | { type: "set_loading_financial"; loadingFinancial: boolean }
  | { type: "set_loading_cash"; loadingCash: boolean }
  | { type: "set_loading_trust"; loadingTrust: boolean }
  | { type: "set_loading_operations"; loadingOperations: boolean }
  | { type: "set_loading_capacity"; loadingCapacity: boolean }
  | { type: "set_loading_quality"; loadingQuality: boolean }
  | { type: "set_loading_equity"; loadingEquity: boolean }
  | { type: "set_loading_admin_financial"; loadingAdminFinancial: boolean }
  | { type: "set_loading_governance"; loadingGovernance: boolean }
  | { type: "set_error"; error: string | null }
  | { type: "reset_business_loading" }
  | { type: "start_business_load" }
  | { type: "reset_admin_loading" }
  | { type: "start_admin_load" }
  | { type: "business_load_error"; error: string }
  | { type: "admin_load_error"; error: string }

const emptyBusinessData = {
  periodInfo: null as MetricsPeriodInfo | null,
  operationalSummary: null as BusinessOperationalMetrics | null,
  operationalCharts: null as BusinessOperationalMetrics | null,
  financial: null as BusinessFinancialMetrics | null,
  cash: null as BusinessCashMetrics | null,
  trust: null as BusinessTrustMetrics | null,
}

const emptyAdminData = {
  periodInfo: null as MetricsPeriodInfo | null,
  operations: null as PoolAdminOperationsMetrics | null,
  capacity: null as PoolAdminCapacityMetrics | null,
  quality: null as PoolAdminQualityMetrics | null,
  equity: null as PoolAdminEquityMetrics | null,
  adminFinancial: null as PoolAdminFinancialMetrics | null,
  governance: null as PoolAdminGovernanceMetrics | null,
}

export function metricsDataReducer(state: MetricsDataState, action: MetricsDataAction): MetricsDataState {
  switch (action.type) {
    case "set_period":
      return { ...state, period: action.period }
    case "set_admin_pools":
      return { ...state, adminPools: action.adminPools, selectedPoolId: action.selectedPoolId }
    case "set_selected_pool_id":
      return { ...state, selectedPoolId: action.selectedPoolId }
    case "reset_business_data":
      return { ...state, ...emptyBusinessData }
    case "reset_admin_data":
      return { ...state, ...emptyAdminData }
    case "set_period_info":
      return { ...state, periodInfo: action.periodInfo }
    case "set_operational_summary":
      return { ...state, operationalSummary: action.operationalSummary }
    case "set_operational_charts":
      return { ...state, operationalCharts: action.operationalCharts }
    case "set_financial":
      return { ...state, financial: action.financial }
    case "set_cash":
      return { ...state, cash: action.cash }
    case "set_trust":
      return { ...state, trust: action.trust }
    case "set_operations":
      return { ...state, operations: action.operations }
    case "set_capacity":
      return { ...state, capacity: action.capacity }
    case "set_quality":
      return { ...state, quality: action.quality }
    case "set_equity":
      return { ...state, equity: action.equity }
    case "set_admin_financial":
      return { ...state, adminFinancial: action.adminFinancial }
    case "set_governance":
      return { ...state, governance: action.governance }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export function metricsUiReducer(state: MetricsUiState, action: MetricsUiAction): MetricsUiState {
  switch (action.type) {
    case "set_loading_summary":
      return { ...state, loadingSummary: action.loadingSummary }
    case "set_loading_charts":
      return { ...state, loadingCharts: action.loadingCharts }
    case "set_loading_financial":
      return { ...state, loadingFinancial: action.loadingFinancial }
    case "set_loading_cash":
      return { ...state, loadingCash: action.loadingCash }
    case "set_loading_trust":
      return { ...state, loadingTrust: action.loadingTrust }
    case "set_loading_operations":
      return { ...state, loadingOperations: action.loadingOperations }
    case "set_loading_capacity":
      return { ...state, loadingCapacity: action.loadingCapacity }
    case "set_loading_quality":
      return { ...state, loadingQuality: action.loadingQuality }
    case "set_loading_equity":
      return { ...state, loadingEquity: action.loadingEquity }
    case "set_loading_admin_financial":
      return { ...state, loadingAdminFinancial: action.loadingAdminFinancial }
    case "set_loading_governance":
      return { ...state, loadingGovernance: action.loadingGovernance }
    case "set_error":
      return { ...state, error: action.error }
    case "reset_business_loading":
      return {
        ...state,
        loadingSummary: false,
        loadingCharts: false,
        loadingFinancial: false,
        loadingCash: false,
        loadingTrust: false,
        error: null,
      }
    case "start_business_load":
      return {
        ...state,
        loadingSummary: true,
        loadingCharts: true,
        loadingFinancial: true,
        loadingCash: true,
        loadingTrust: true,
        error: null,
      }
    case "reset_admin_loading":
      return {
        ...state,
        loadingOperations: false,
        loadingCapacity: false,
        loadingQuality: false,
        loadingEquity: false,
        loadingAdminFinancial: false,
        loadingGovernance: false,
        error: null,
      }
    case "start_admin_load":
      return {
        ...state,
        loadingOperations: true,
        loadingCapacity: true,
        loadingQuality: true,
        loadingEquity: true,
        loadingAdminFinancial: true,
        loadingGovernance: true,
        error: null,
      }
    case "business_load_error":
      return {
        ...state,
        error: action.error,
        loadingSummary: false,
        loadingCharts: false,
        loadingFinancial: false,
        loadingCash: false,
        loadingTrust: false,
      }
    case "admin_load_error":
      return {
        ...state,
        error: action.error,
        loadingOperations: false,
        loadingCapacity: false,
        loadingQuality: false,
        loadingEquity: false,
        loadingAdminFinancial: false,
        loadingGovernance: false,
      }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export function createInitialMetricsDataState(storedPoolId: number | null): MetricsDataState {
  return {
    period: "7d",
    adminPools: [],
    selectedPoolId: storedPoolId,
    periodInfo: null,
    operationalSummary: null,
    operationalCharts: null,
    financial: null,
    cash: null,
    trust: null,
    operations: null,
    capacity: null,
    quality: null,
    equity: null,
    adminFinancial: null,
    governance: null,
  }
}

export const initialMetricsUiState: MetricsUiState = {
  loadingSummary: false,
  loadingCharts: false,
  loadingFinancial: false,
  loadingCash: false,
  loadingTrust: false,
  loadingOperations: false,
  loadingCapacity: false,
  loadingQuality: false,
  loadingEquity: false,
  loadingAdminFinancial: false,
  loadingGovernance: false,
  error: null,
}
