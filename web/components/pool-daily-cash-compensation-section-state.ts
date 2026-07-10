export type PoolDailyTransferRow = {
  id: number
  business_id: number
  business_name: string
  direction: "BUSINESS_TO_ADMIN" | "ADMIN_TO_BUSINESS"
  amount: number
  status: string
  cash_origin_total: number | null
  cash_destination_total: number | null
  net_balance: number | null
  has_proof: boolean
  proof_uploaded_at: string | null
  rejection_reason: string | null
  proof_deadline_at: string | null
}

export type PoolDailyCycleRow = {
  id: number
  pool_id: number
  period_start: string
  period_end: string
  status: string
  reconciliation_ok: boolean | null
  transfers: PoolDailyTransferRow[]
  inbound_approved_count: number
  inbound_total_count: number
  outbound_paid_count: number
  outbound_total_count: number
}

export type PoolDailyPayoutInfo = {
  admin_payout_cbu: string | null
  admin_payout_alias: string | null
}

export type PoolDailyCashCompensationDataState = {
  cycles: PoolDailyCycleRow[]
  selectedCycleId: number | null
  matrix: PoolDailyCycleRow | null
  payout: PoolDailyPayoutInfo | null
  loading: boolean
  matrixLoading: boolean
  loadError: string | null
  catchUpBusy: boolean
  busyId: number | null
}

export type PoolDailyCashCompensationDataAction =
  | { type: "load_start" }
  | { type: "load_end" }
  | { type: "load_success"; cycles: PoolDailyCycleRow[]; payout: PoolDailyPayoutInfo | null; selectedCycleId: number | null; matrix: PoolDailyCycleRow | null }
  | { type: "load_error"; error: string }
  | { type: "matrix_load_start"; cycleId: number }
  | { type: "matrix_load_success"; matrix: PoolDailyCycleRow | null }
  | { type: "matrix_load_end" }
  | { type: "set_catch_up_busy"; busy: boolean }
  | { type: "set_busy_id"; busyId: number | null }

export function poolDailyCashCompensationDataReducer(
  state: PoolDailyCashCompensationDataState,
  action: PoolDailyCashCompensationDataAction,
): PoolDailyCashCompensationDataState {
  switch (action.type) {
    case "load_start":
      return { ...state, loading: true, loadError: null }
    case "load_end":
      return { ...state, loading: false }
    case "load_success":
      return {
        ...state,
        cycles: action.cycles,
        payout: action.payout,
        selectedCycleId: action.selectedCycleId,
        matrix: action.matrix,
      }
    case "load_error":
      return {
        ...state,
        cycles: [],
        matrix: null,
        selectedCycleId: null,
        loadError: action.error,
      }
    case "matrix_load_start":
      return { ...state, selectedCycleId: action.cycleId, matrixLoading: true }
    case "matrix_load_success":
      return { ...state, matrix: action.matrix }
    case "matrix_load_end":
      return { ...state, matrixLoading: false }
    case "set_catch_up_busy":
      return { ...state, catchUpBusy: action.busy }
    case "set_busy_id":
      return { ...state, busyId: action.busyId }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialPoolDailyCashCompensationDataState: PoolDailyCashCompensationDataState = {
  cycles: [],
  selectedCycleId: null,
  matrix: null,
  payout: null,
  loading: true,
  matrixLoading: false,
  loadError: null,
  catchUpBusy: false,
  busyId: null,
}

export type PoolDailyCashCompensationUiState = {
  rejectReason: string
  rejectTarget: number | null
}

export type PoolDailyCashCompensationUiAction =
  | { type: "set_reject_target"; target: number | null }
  | { type: "set_reject_reason"; reason: string }
  | { type: "clear_reject" }

export function poolDailyCashCompensationUiReducer(
  state: PoolDailyCashCompensationUiState,
  action: PoolDailyCashCompensationUiAction,
): PoolDailyCashCompensationUiState {
  switch (action.type) {
    case "set_reject_target":
      return { ...state, rejectTarget: action.target }
    case "set_reject_reason":
      return { ...state, rejectReason: action.reason }
    case "clear_reject":
      return { rejectReason: "", rejectTarget: null }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialPoolDailyCashCompensationUiState: PoolDailyCashCompensationUiState = {
  rejectReason: "",
  rejectTarget: null,
}
