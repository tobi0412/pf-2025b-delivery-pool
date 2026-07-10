export type PoolCashLimitConfigState = {
  limit: string
  graceHours: string
  loading: boolean
  saving: boolean
  message: string | null
}

export type PoolCashLimitConfigAction =
  | { type: "load_start" }
  | { type: "load_success"; limit: string; graceHours: string }
  | { type: "load_end" }
  | { type: "set_limit"; limit: string }
  | { type: "set_grace_hours"; graceHours: string }
  | { type: "save_start" }
  | { type: "save_end"; message: string | null }

export function poolCashLimitConfigReducer(
  state: PoolCashLimitConfigState,
  action: PoolCashLimitConfigAction,
): PoolCashLimitConfigState {
  switch (action.type) {
    case "load_start":
      return { ...state, loading: true }
    case "load_success":
      return { ...state, limit: action.limit, graceHours: action.graceHours }
    case "load_end":
      return { ...state, loading: false }
    case "set_limit":
      return { ...state, limit: action.limit }
    case "set_grace_hours":
      return { ...state, graceHours: action.graceHours }
    case "save_start":
      return { ...state, saving: true, message: null }
    case "save_end":
      return { ...state, saving: false, message: action.message }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialPoolCashLimitConfigState: PoolCashLimitConfigState = {
  limit: "",
  graceHours: "",
  loading: true,
  saving: false,
  message: null,
}
