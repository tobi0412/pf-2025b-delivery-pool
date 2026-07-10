export type RegisterAdminPageState = {
  loading: boolean
  error: string | null
  name: string
  email: string
  password: string
  payoutCbu: string
  payoutAlias: string
}

export type RegisterAdminPageAction =
  | { type: "set_loading"; loading: boolean }
  | { type: "set_error"; error: string | null }
  | { type: "set_name"; name: string }
  | { type: "set_email"; email: string }
  | { type: "set_password"; password: string }
  | { type: "set_payout_cbu"; payoutCbu: string }
  | { type: "set_payout_alias"; payoutAlias: string }
  | { type: "submit_start" }

export function registerAdminPageReducer(
  state: RegisterAdminPageState,
  action: RegisterAdminPageAction,
): RegisterAdminPageState {
  switch (action.type) {
    case "set_loading":
      return { ...state, loading: action.loading }
    case "set_error":
      return { ...state, error: action.error }
    case "set_name":
      return { ...state, name: action.name }
    case "set_email":
      return { ...state, email: action.email }
    case "set_password":
      return { ...state, password: action.password }
    case "set_payout_cbu":
      return { ...state, payoutCbu: action.payoutCbu }
    case "set_payout_alias":
      return { ...state, payoutAlias: action.payoutAlias }
    case "submit_start":
      return { ...state, error: null }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialRegisterAdminPageState: RegisterAdminPageState = {
  loading: false,
  error: null,
  name: "",
  email: "",
  password: "",
  payoutCbu: "",
  payoutAlias: "",
}
