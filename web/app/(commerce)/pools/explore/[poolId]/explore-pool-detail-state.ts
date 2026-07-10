export type PoolTerms = { pool_id: number; terms_version: string; terms_text: string | null }

export type ExplorePoolDetailState = {
  loading: boolean
  poolName: string
  terms: PoolTerms | null
  termsAccepted: boolean
  message: string
  busy: boolean
  error: string | null
}

export type ExplorePoolDetailAction =
  | { type: "load_start" }
  | { type: "load_success"; poolName: string; terms: PoolTerms | null }
  | { type: "load_end" }
  | { type: "load_error"; error: string }
  | { type: "set_terms_accepted"; termsAccepted: boolean }
  | { type: "set_message"; message: string }
  | { type: "submit_start" }
  | { type: "submit_end" }
  | { type: "set_error"; error: string | null }
  | { type: "set_busy"; busy: boolean }

export function explorePoolDetailReducer(
  state: ExplorePoolDetailState,
  action: ExplorePoolDetailAction,
): ExplorePoolDetailState {
  switch (action.type) {
    case "load_start":
      return { ...state, loading: true }
    case "load_success":
      return { ...state, poolName: action.poolName, terms: action.terms, error: null }
    case "load_end":
      return { ...state, loading: false }
    case "load_error":
      return { ...state, error: action.error }
    case "set_terms_accepted":
      return { ...state, termsAccepted: action.termsAccepted }
    case "set_message":
      return { ...state, message: action.message }
    case "submit_start":
      return { ...state, busy: true, error: null }
    case "submit_end":
      return { ...state, busy: false }
    case "set_error":
      return { ...state, error: action.error }
    case "set_busy":
      return { ...state, busy: action.busy }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialExplorePoolDetailState: ExplorePoolDetailState = {
  loading: true,
  poolName: "",
  terms: null,
  termsAccepted: false,
  message: "",
  busy: false,
  error: null,
}
