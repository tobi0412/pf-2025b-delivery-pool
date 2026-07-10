export type TransferRow = {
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

export type CycleRow = {
  id: number
  period_start: string
  period_end: string
  status: string
  transfers: TransferRow[]
}

export type PayoutInfo = {
  admin_payout_cbu: string | null
  admin_payout_alias: string | null
}

export type DailyCashCompensationBusinessDataState = {
  cycle: CycleRow | null
  cycles: CycleRow[]
  selectedCycleId: number | null
  payout: PayoutInfo | null
  loading: boolean
  cycleLoading: boolean
  error: string | null
  busyTransferId: number | null
}

export type DailyCashCompensationBusinessDataAction =
  | { type: "load_start" }
  | { type: "load_end" }
  | { type: "set_error"; error: string | null }
  | { type: "load_success"; cycles: CycleRow[]; cycleId: number | null; cycle: CycleRow | null; payout: PayoutInfo | null }
  | { type: "load_cycles_error"; error: string }
  | { type: "select_cycle_start"; cycleId: number }
  | { type: "select_cycle_from_list"; cycle: CycleRow }
  | { type: "select_cycle_success"; cycle: CycleRow }
  | { type: "select_cycle_end" }
  | { type: "set_busy_transfer_id"; busyTransferId: number | null }

export function dailyCashCompensationBusinessDataReducer(
  state: DailyCashCompensationBusinessDataState,
  action: DailyCashCompensationBusinessDataAction,
): DailyCashCompensationBusinessDataState {
  switch (action.type) {
    case "load_start":
      return { ...state, loading: true, error: null }
    case "load_end":
      return { ...state, loading: false }
    case "set_error":
      return { ...state, error: action.error }
    case "load_success":
      return {
        ...state,
        cycles: action.cycles,
        selectedCycleId: action.cycleId,
        cycle: action.cycle,
        payout: action.payout,
      }
    case "load_cycles_error":
      return { ...state, cycle: null, cycles: [], error: action.error }
    case "select_cycle_start":
      return { ...state, selectedCycleId: action.cycleId, cycleLoading: true, error: null }
    case "select_cycle_from_list":
      return {
        ...state,
        selectedCycleId: action.cycle.id,
        cycle: action.cycle,
        cycleLoading: false,
      }
    case "select_cycle_success":
      return { ...state, cycle: action.cycle, cycleLoading: false }
    case "select_cycle_end":
      return { ...state, cycleLoading: false }
    case "set_busy_transfer_id":
      return { ...state, busyTransferId: action.busyTransferId }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialDailyCashCompensationBusinessDataState: DailyCashCompensationBusinessDataState = {
  cycle: null,
  cycles: [],
  selectedCycleId: null,
  payout: null,
  loading: true,
  cycleLoading: false,
  error: null,
  busyTransferId: null,
}

export type DailyCashCompensationBusinessUiState = {
  detailTransfer: TransferRow | null
}

export type DailyCashCompensationBusinessUiAction =
  | { type: "set_detail_transfer"; transfer: TransferRow | null }

export function dailyCashCompensationBusinessUiReducer(
  state: DailyCashCompensationBusinessUiState,
  action: DailyCashCompensationBusinessUiAction,
): DailyCashCompensationBusinessUiState {
  switch (action.type) {
    case "set_detail_transfer":
      return { detailTransfer: action.transfer }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialDailyCashCompensationBusinessUiState: DailyCashCompensationBusinessUiState = {
  detailTransfer: null,
}
