export type PoolDiscoveryConfigState = {
  openForRequests: boolean
  maxRiders: string
  maxBusinesses: string
  loading: boolean
  saving: boolean
  message: string | null
}

export type PoolDiscoveryConfigAction =
  | { type: "load_start" }
  | { type: "load_success"; openForRequests: boolean; maxRiders: string; maxBusinesses: string }
  | { type: "load_end" }
  | { type: "set_open_for_requests"; openForRequests: boolean }
  | { type: "set_max_riders"; maxRiders: string }
  | { type: "set_max_businesses"; maxBusinesses: string }
  | { type: "save_start" }
  | { type: "save_end"; message: string | null }

export function poolDiscoveryConfigReducer(
  state: PoolDiscoveryConfigState,
  action: PoolDiscoveryConfigAction,
): PoolDiscoveryConfigState {
  switch (action.type) {
    case "load_start":
      return { ...state, loading: true }
    case "load_success":
      return {
        ...state,
        openForRequests: action.openForRequests,
        maxRiders: action.maxRiders,
        maxBusinesses: action.maxBusinesses,
      }
    case "load_end":
      return { ...state, loading: false }
    case "set_open_for_requests":
      return { ...state, openForRequests: action.openForRequests }
    case "set_max_riders":
      return { ...state, maxRiders: action.maxRiders }
    case "set_max_businesses":
      return { ...state, maxBusinesses: action.maxBusinesses }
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

export const initialPoolDiscoveryConfigState: PoolDiscoveryConfigState = {
  openForRequests: true,
  maxRiders: "",
  maxBusinesses: "",
  loading: true,
  saving: false,
  message: null,
}
