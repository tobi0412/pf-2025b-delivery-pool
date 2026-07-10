export type CashSettlementRow = {
  id: number
  rider_id: number | null
  rider_name: string | null
  rider_phone?: string | null
  business_id: number | null
  business_name: string | null
  business_phone?: string | null
  amount: number
  status: "PENDING" | "CONFIRMED" | "REJECTED"
  created_at: string
  confirmed_at: string | null
  rejected_at: string | null
  rejection_reason: string | null
}

export type CashSettlementsPendingDataState = {
  items: CashSettlementRow[]
  loading: boolean
  error: string | null
  busyId: number | null
}

export type CashSettlementsPendingDataAction =
  | { type: "load_start" }
  | { type: "load_success"; items: CashSettlementRow[]; clearError?: boolean }
  | { type: "load_end" }
  | { type: "set_error"; error: string }
  | { type: "set_busy_id"; busyId: number | null }

export function cashSettlementsPendingDataReducer(
  state: CashSettlementsPendingDataState,
  action: CashSettlementsPendingDataAction,
): CashSettlementsPendingDataState {
  switch (action.type) {
    case "load_start":
      return { ...state, loading: true, error: null }
    case "load_success":
      return {
        ...state,
        items: action.items,
        error: action.clearError ? null : state.error,
      }
    case "load_end":
      return { ...state, loading: false }
    case "set_error":
      return { ...state, error: action.error }
    case "set_busy_id":
      return { ...state, busyId: action.busyId }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialCashSettlementsPendingDataState: CashSettlementsPendingDataState = {
  items: [],
  loading: true,
  error: null,
  busyId: null,
}

export type CashSettlementsPendingUiState = {
  rejectTarget: CashSettlementRow | null
  rejectReason: string
}

export type CashSettlementsPendingUiAction =
  | { type: "open_reject"; target: CashSettlementRow }
  | { type: "set_reject_reason"; reason: string }
  | { type: "close_reject" }

export function cashSettlementsPendingUiReducer(
  state: CashSettlementsPendingUiState,
  action: CashSettlementsPendingUiAction,
): CashSettlementsPendingUiState {
  switch (action.type) {
    case "open_reject":
      return { rejectTarget: action.target, rejectReason: "" }
    case "set_reject_reason":
      return { ...state, rejectReason: action.reason }
    case "close_reject":
      return { rejectTarget: null, rejectReason: "" }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialCashSettlementsPendingUiState: CashSettlementsPendingUiState = {
  rejectTarget: null,
  rejectReason: "",
}
