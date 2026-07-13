import { getStoredMainSection } from "@/lib/liquidaciones-preferences"

export type LiquidationDashboardRow = {
  id: number
  pool_id: number
  period_start: string
  period_end: string
  status: "OPEN" | "CLOSED" | string
  created_at: string
  closed_at: string | null
}

export type LiquidationDashboardRiderPayLine = {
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

export type LiquidationDashboardBusinessCostLine = {
  business_id: number
  business_name: string
  deliveries_count: number
  equal_share: number
  dynamic_share: number
  total_cost: number
}

export type LiquidationDashboardAdjustmentLine = {
  id: number
  rider_id: number
  type: string
  code: string
  amount: number
  order_id: number | null
  notes: string | null
}

export type LiquidationDashboardRiderPayPreview = {
  preview: boolean
  pool_total_cost: number
  reconciliation_ok: boolean
  riders: LiquidationDashboardRiderPayLine[]
  businesses: LiquidationDashboardBusinessCostLine[]
  adjustments: LiquidationDashboardAdjustmentLine[]
}

export type LiquidationDashboardSummary = {
  liquidation_id: number
  pool_id: number
  orders_delivered_count: number
  cash_collected_total: number
  cash_settled_total: number
}

export type LiquidationDashboardPayoutInfo = {
  admin_payout_cbu: string | null
  admin_payout_alias: string | null
  my_payout_cbu: string | null
  my_payout_alias: string | null
  rider_payouts: {
    rider_id: number
    rider_name: string
    phone?: string | null
    payout_cbu: string | null
    payout_alias: string | null
  }[]
  business_payouts?: {
    business_id: number
    business_name: string
    payout_cbu: string | null
    payout_alias: string | null
  }[]
}

export type LiquidationDashboardRiderPayout = {
  id: number | null
  liquidation_id: number
  rider_id: number
  rider_name: string
  amount: number
  status: "PENDING" | "PAID"
  paid_at: string | null
  paid_by_auth_user_id: string | null
  has_proof?: boolean
  proof_uploaded_at?: string | null
}

export type LiquidationDashboardBusinessServicePayment = {
  id: number | null
  liquidation_id: number
  business_id: number
  business_name: string
  amount: number
  status: "PENDING" | "PROOF_SUBMITTED" | "APPROVED" | "REJECTED" | "PAID" | string
  has_proof: boolean
  proof_uploaded_at: string | null
  reviewed_at: string | null
  rejection_reason: string | null
}

export type LiquidationDashboardDetailTarget =
  | {
      kind: "rider"
      line: LiquidationDashboardRiderPayLine
      payout?: LiquidationDashboardPayoutInfo["rider_payouts"][number]
    }
  | { kind: "business-service"; line: LiquidationDashboardBusinessCostLine }
  | null

export type LiquidationDashboardMainSection = "weekly" | "daily"

export function mergeLiquidationDashboardRiderPayouts(
  previous: LiquidationDashboardRiderPayout[],
  incoming: LiquidationDashboardRiderPayout[],
): LiquidationDashboardRiderPayout[] {
  const rows = new Map<number, LiquidationDashboardRiderPayout>()
  for (const payout of incoming) rows.set(payout.rider_id, payout)

  for (const payout of previous) {
    const next = rows.get(payout.rider_id)
    if (payout.status === "PAID" && (!next || next.status !== "PAID")) {
      rows.set(payout.rider_id, payout)
    }
  }

  return Array.from(rows.values())
}

export type LiquidationsDashboardDataState = {
  liquidations: LiquidationDashboardRow[]
  selectedLiquidationId: number | null
  honorarios: LiquidationDashboardRiderPayPreview | null
  summary: LiquidationDashboardSummary | null
  payoutInfo: LiquidationDashboardPayoutInfo | null
  riderPayouts: LiquidationDashboardRiderPayout[]
  businessServicePayments: LiquidationDashboardBusinessServicePayment[]
  liquidationPendingIds: Set<number>
  loadingPool: boolean
  loadingDetail: boolean
  error: string | null
}

export type LiquidationsDashboardDataAction =
  | { type: "set_error"; error: string | null }
  | { type: "load_pool_start" }
  | { type: "load_pool_end" }
  | { type: "load_detail_start" }
  | { type: "load_detail_end" }
  | { type: "load_pool_success"; liquidations: LiquidationDashboardRow[]; selectedLiquidationId: number | null; payoutInfo: LiquidationDashboardPayoutInfo | null }
  | { type: "set_selected_liquidation_id"; selectedLiquidationId: number | null }
  | { type: "load_detail_success"; honorarios: LiquidationDashboardRiderPayPreview | null; summary: LiquidationDashboardSummary | null; businessServicePayments: LiquidationDashboardBusinessServicePayment[]; riderPayouts: LiquidationDashboardRiderPayout[] }
  | { type: "update_liquidation_pending"; liquidationId: number; pending: boolean }
  | { type: "merge_rider_payouts"; incoming: LiquidationDashboardRiderPayout[] }

export function liquidationsDashboardDataReducer(
  state: LiquidationsDashboardDataState,
  action: LiquidationsDashboardDataAction,
): LiquidationsDashboardDataState {
  switch (action.type) {
    case "set_error":
      return { ...state, error: action.error }
    case "load_pool_start":
      return { ...state, loadingPool: true, error: null }
    case "load_pool_end":
      return { ...state, loadingPool: false }
    case "load_detail_start":
      return { ...state, loadingDetail: true, error: null }
    case "load_detail_end":
      return { ...state, loadingDetail: false }
    case "load_pool_success":
      return {
        ...state,
        liquidations: action.liquidations,
        selectedLiquidationId: action.selectedLiquidationId,
        payoutInfo: action.payoutInfo,
      }
    case "set_selected_liquidation_id":
      return { ...state, selectedLiquidationId: action.selectedLiquidationId }
    case "load_detail_success":
      return {
        ...state,
        honorarios: action.honorarios,
        summary: action.summary,
        businessServicePayments: action.businessServicePayments,
        riderPayouts: action.riderPayouts,
      }
    case "update_liquidation_pending": {
      const next = new Set(state.liquidationPendingIds)
      if (action.pending) next.add(action.liquidationId)
      else next.delete(action.liquidationId)
      return { ...state, liquidationPendingIds: next }
    }
    case "merge_rider_payouts":
      return {
        ...state,
        riderPayouts: mergeLiquidationDashboardRiderPayouts(state.riderPayouts, action.incoming),
      }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialLiquidationsDashboardDataState: LiquidationsDashboardDataState = {
  liquidations: [],
  selectedLiquidationId: null,
  honorarios: null,
  summary: null,
  payoutInfo: null,
  riderPayouts: [],
  businessServicePayments: [],
  liquidationPendingIds: new Set(),
  loadingPool: true,
  loadingDetail: false,
  error: null,
}

export type LiquidationsDashboardUiState = {
  detail: LiquidationDashboardDetailTarget
  busyRiderId: number | null
  busyBusinessId: number | null
  rejectBusinessId: number | null
  rejectReason: string
  copyHint: string | null
  mainSection: LiquidationDashboardMainSection
  adminTab: "riders" | "businesses"
  riderFilter: "all" | "paid" | "unpaid"
}

export type LiquidationsDashboardUiAction =
  | { type: "set_detail"; detail: LiquidationDashboardDetailTarget }
  | { type: "set_busy_rider_id"; busyRiderId: number | null }
  | { type: "set_busy_business_id"; busyBusinessId: number | null }
  | { type: "open_reject_business"; businessId: number }
  | { type: "set_reject_reason"; rejectReason: string }
  | { type: "clear_reject_business" }
  | { type: "set_copy_hint"; copyHint: string | null }
  | { type: "set_main_section"; mainSection: LiquidationDashboardMainSection }
  | { type: "set_admin_tab"; adminTab: "riders" | "businesses" }
  | { type: "set_rider_filter"; riderFilter: "all" | "paid" | "unpaid" }

export function liquidationsDashboardUiReducer(
  state: LiquidationsDashboardUiState,
  action: LiquidationsDashboardUiAction,
): LiquidationsDashboardUiState {
  switch (action.type) {
    case "set_detail":
      return { ...state, detail: action.detail }
    case "set_busy_rider_id":
      return { ...state, busyRiderId: action.busyRiderId }
    case "set_busy_business_id":
      return { ...state, busyBusinessId: action.busyBusinessId }
    case "open_reject_business":
      return { ...state, rejectBusinessId: action.businessId }
    case "set_reject_reason":
      return { ...state, rejectReason: action.rejectReason }
    case "clear_reject_business":
      return { ...state, rejectBusinessId: null, rejectReason: "" }
    case "set_copy_hint":
      return { ...state, copyHint: action.copyHint }
    case "set_main_section":
      return { ...state, mainSection: action.mainSection }
    case "set_admin_tab":
      return { ...state, adminTab: action.adminTab }
    case "set_rider_filter":
      return { ...state, riderFilter: action.riderFilter }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialLiquidationsDashboardUiState: LiquidationsDashboardUiState = {
  detail: null,
  busyRiderId: null,
  busyBusinessId: null,
  rejectBusinessId: null,
  rejectReason: "",
  copyHint: null,
  mainSection: getStoredMainSection(),
  adminTab: "riders",
  riderFilter: "all",
}
