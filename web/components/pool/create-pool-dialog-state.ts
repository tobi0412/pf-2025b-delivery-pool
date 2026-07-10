export type CreatePoolDialogState = {
  name: string
  centerAddress: string
  centerLat: number | null
  centerLon: number | null
  radius: string
  cashLimit: string
  validationError: string | null
}

export type CreatePoolDialogAction =
  | { type: "reset" }
  | { type: "set_name"; name: string }
  | { type: "set_center_address"; address: string; lat?: number | null; lon?: number | null }
  | { type: "set_place"; address: string; lat: number | null; lon: number | null }
  | { type: "set_radius"; radius: string }
  | { type: "set_cash_limit"; cashLimit: string }
  | { type: "set_validation_error"; error: string | null }

export function createPoolDialogReducer(
  state: CreatePoolDialogState,
  action: CreatePoolDialogAction,
): CreatePoolDialogState {
  switch (action.type) {
    case "reset":
      return initialCreatePoolDialogState
    case "set_name":
      return { ...state, name: action.name }
    case "set_center_address":
      return {
        ...state,
        centerAddress: action.address,
        centerLat: action.lat !== undefined ? action.lat : null,
        centerLon: action.lon !== undefined ? action.lon : null,
      }
    case "set_place":
      return {
        ...state,
        centerAddress: action.address,
        centerLat: action.lat,
        centerLon: action.lon,
        validationError: null,
      }
    case "set_radius":
      return { ...state, radius: action.radius }
    case "set_cash_limit":
      return { ...state, cashLimit: action.cashLimit }
    case "set_validation_error":
      return { ...state, validationError: action.error }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialCreatePoolDialogState: CreatePoolDialogState = {
  name: "",
  centerAddress: "",
  centerLat: null,
  centerLon: null,
  radius: "50000",
  cashLimit: "500000",
  validationError: null,
}
