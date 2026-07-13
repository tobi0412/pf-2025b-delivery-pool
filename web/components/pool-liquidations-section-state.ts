export type PoolLiquidationRow = {
  id: number
  pool_id: number
  period_start: string
  period_end: string
  status: string
  created_at: string
  closed_at: string | null
}

export type PoolLiquidationSummary = {
  liquidation_id: number
  pool_id: number
  orders_delivered_count: number
  cash_collected_total: number
  cash_settled_total: number
}

export type PoolRiderPayLine = {
  rider_id: number
  rider_name: string
  hours_billed: number
  gross_honorarium: number
  penalties_total: number
  bonuses_total: number
  cash_compensation: number
  net_honorarium: number
  slots_completed: number
}

export type PoolBusinessCostLine = {
  business_id: number
  business_name: string
  deliveries_count: number
  equal_share: number
  dynamic_share: number
  total_cost: number
}

export type PoolAdjustmentLine = {
  id: number
  rider_id: number
  type: string
  code: string
  amount: number
  order_id: number | null
  notes: string | null
}

export type PoolRiderPayPreview = {
  preview: boolean
  pool_total_cost: number
  reconciliation_ok: boolean
  riders: PoolRiderPayLine[]
  businesses: PoolBusinessCostLine[]
  adjustments: PoolAdjustmentLine[]
}

export type PoolCashBalanceLine = {
  business_id: number
  business_name: string
  cash_origin_total: number
  cash_destination_total: number
  net_balance: number
  action: "PAY_TO_ADMIN" | "RECEIVE_FROM_ADMIN" | "BALANCED"
}

export type PoolCashBalancePreview = {
  preview: boolean
  reconciliation_ok: boolean
  pool_cash_collected_total: number
  pool_cash_settled_confirmed_total: number
  lines: PoolCashBalanceLine[]
}

export type PoolLiquidationTab = "honorarios" | "cash"

export type PoolRosterRider = { id: number; name: string }

export type PoolLiquidationsDataState = {
  liquidations: PoolLiquidationRow[]
  selectedId: number | null
  honorarios: PoolRiderPayPreview | null
  cashBalances: PoolCashBalancePreview | null
  adminPayoutCbu: string | null
  summary: PoolLiquidationSummary | null
  rosterRiders: PoolRosterRider[]
  busy: boolean
  error: string | null
}

export type PoolLiquidationsDataAction =
  | { type: "set_liquidations"; liquidations: PoolLiquidationRow[]; selectedId?: number | null }
  | { type: "set_selected_id"; selectedId: number | null }
  | { type: "set_detail"; honorarios: PoolRiderPayPreview | null; summary: PoolLiquidationSummary | null; cashBalances: PoolCashBalancePreview | null }
  | { type: "set_admin_payout_cbu"; adminPayoutCbu: string | null }
  | { type: "set_roster_riders"; rosterRiders: PoolRosterRider[] }
  | { type: "set_busy"; busy: boolean }
  | { type: "set_error"; error: string | null }

export function poolLiquidationsDataReducer(
  state: PoolLiquidationsDataState,
  action: PoolLiquidationsDataAction,
): PoolLiquidationsDataState {
  switch (action.type) {
    case "set_liquidations":
      return {
        ...state,
        liquidations: action.liquidations,
        selectedId: action.selectedId !== undefined ? action.selectedId : state.selectedId,
      }
    case "set_selected_id":
      return { ...state, selectedId: action.selectedId }
    case "set_detail":
      return {
        ...state,
        honorarios: action.honorarios,
        summary: action.summary,
        cashBalances: action.cashBalances,
      }
    case "set_admin_payout_cbu":
      return { ...state, adminPayoutCbu: action.adminPayoutCbu }
    case "set_roster_riders":
      return { ...state, rosterRiders: action.rosterRiders }
    case "set_busy":
      return { ...state, busy: action.busy }
    case "set_error":
      return { ...state, error: action.error }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialPoolLiquidationsDataState: PoolLiquidationsDataState = {
  liquidations: [],
  selectedId: null,
  honorarios: null,
  cashBalances: null,
  adminPayoutCbu: null,
  summary: null,
  rosterRiders: [],
  busy: false,
  error: null,
}

export type PoolLiquidationsUiState = {
  activeTab: PoolLiquidationTab
  periodStart: string
  periodEnd: string
  adjRiderId: string
  adjAmount: string
  adjNotes: string
}

export type PoolLiquidationsUiAction =
  | { type: "set_active_tab"; activeTab: PoolLiquidationTab }
  | { type: "set_period_start"; periodStart: string }
  | { type: "set_period_end"; periodEnd: string }
  | { type: "set_adj_rider_id"; adjRiderId: string }
  | { type: "set_adj_amount"; adjAmount: string }
  | { type: "set_adj_notes"; adjNotes: string }
  | { type: "clear_adj_form" }

export function poolLiquidationsUiReducer(
  state: PoolLiquidationsUiState,
  action: PoolLiquidationsUiAction,
): PoolLiquidationsUiState {
  switch (action.type) {
    case "set_active_tab":
      return { ...state, activeTab: action.activeTab }
    case "set_period_start":
      return { ...state, periodStart: action.periodStart }
    case "set_period_end":
      return { ...state, periodEnd: action.periodEnd }
    case "set_adj_rider_id":
      return { ...state, adjRiderId: action.adjRiderId }
    case "set_adj_amount":
      return { ...state, adjAmount: action.adjAmount }
    case "set_adj_notes":
      return { ...state, adjNotes: action.adjNotes }
    case "clear_adj_form":
      return { ...state, adjAmount: "", adjNotes: "" }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialPoolLiquidationsUiState: PoolLiquidationsUiState = {
  activeTab: "honorarios",
  periodStart: "",
  periodEnd: "",
  adjRiderId: "",
  adjAmount: "",
  adjNotes: "",
}
