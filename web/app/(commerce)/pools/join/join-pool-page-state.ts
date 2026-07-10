export type PoolTerms = { pool_id: number; terms_version: string; terms_text: string | null }

export type JoinPoolPageState = {
  token: string
  error: string | null
  busy: boolean
  terms: PoolTerms | null
  termsAccepted: boolean
}

export type JoinPoolPageAction =
  | { type: "set_token"; token: string }
  | { type: "set_error"; error: string | null }
  | { type: "set_busy"; busy: boolean }
  | { type: "set_terms"; terms: PoolTerms | null }
  | { type: "set_terms_accepted"; termsAccepted: boolean }
  | { type: "submit_start" }
  | { type: "submit_end" }

export function joinPoolPageReducer(state: JoinPoolPageState, action: JoinPoolPageAction): JoinPoolPageState {
  switch (action.type) {
    case "set_token":
      return { ...state, token: action.token }
    case "set_error":
      return { ...state, error: action.error }
    case "set_busy":
      return { ...state, busy: action.busy }
    case "set_terms":
      return { ...state, terms: action.terms }
    case "set_terms_accepted":
      return { ...state, termsAccepted: action.termsAccepted }
    case "submit_start":
      return { ...state, busy: true, error: null }
    case "submit_end":
      return { ...state, busy: false }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialJoinPoolPageState: JoinPoolPageState = {
  token: "",
  error: null,
  busy: false,
  terms: null,
  termsAccepted: false,
}
