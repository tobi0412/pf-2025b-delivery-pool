export type PoolRiderPayConfigState = {
  hourlyRate: string
  alpha: string
  loading: boolean
  saving: boolean
  message: string | null
}

export type PoolRiderPayConfigAction =
  | { type: "load_start" }
  | { type: "load_success"; hourlyRate: string; alpha: string }
  | { type: "load_end" }
  | { type: "set_hourly_rate"; hourlyRate: string }
  | { type: "set_alpha"; alpha: string }
  | { type: "save_start" }
  | { type: "save_end"; message: string | null }

export function poolRiderPayConfigReducer(
  state: PoolRiderPayConfigState,
  action: PoolRiderPayConfigAction,
): PoolRiderPayConfigState {
  switch (action.type) {
    case "load_start":
      return { ...state, loading: true }
    case "load_success":
      return { ...state, hourlyRate: action.hourlyRate, alpha: action.alpha }
    case "load_end":
      return { ...state, loading: false }
    case "set_hourly_rate":
      return { ...state, hourlyRate: action.hourlyRate }
    case "set_alpha":
      return { ...state, alpha: action.alpha }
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

export const initialPoolRiderPayConfigState: PoolRiderPayConfigState = {
  hourlyRate: "",
  alpha: "0.5",
  loading: true,
  saving: false,
  message: null,
}
