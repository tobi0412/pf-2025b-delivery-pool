export type LoginPageState = {
  email: string
  password: string
  loading: boolean
  error: string | null
  info: string | null
}

export type LoginPageAction =
  | { type: "set_email"; email: string }
  | { type: "set_password"; password: string }
  | { type: "set_loading"; loading: boolean }
  | { type: "set_error"; error: string | null }
  | { type: "set_info"; info: string | null }
  | { type: "submit_start" }

export function loginPageReducer(state: LoginPageState, action: LoginPageAction): LoginPageState {
  switch (action.type) {
    case "set_email":
      return { ...state, email: action.email }
    case "set_password":
      return { ...state, password: action.password }
    case "set_loading":
      return { ...state, loading: action.loading }
    case "set_error":
      return { ...state, error: action.error }
    case "set_info":
      return { ...state, info: action.info }
    case "submit_start":
      return { ...state, error: null }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialLoginPageState: LoginPageState = {
  email: "",
  password: "",
  loading: false,
  error: null,
  info: null,
}
