import type { ActiveOrder } from "@/lib/active-order"

export type OperationsDashboardUiState = {
  mapOpen: boolean
  addressFixOrder: ActiveOrder | null
}

export type OperationsDashboardUiAction =
  | { type: "set_map_open"; open: boolean }
  | { type: "set_address_fix_order"; order: ActiveOrder | null }

export function operationsDashboardUiReducer(
  state: OperationsDashboardUiState,
  action: OperationsDashboardUiAction,
): OperationsDashboardUiState {
  switch (action.type) {
    case "set_map_open":
      return { ...state, mapOpen: action.open }
    case "set_address_fix_order":
      return { ...state, addressFixOrder: action.order }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialOperationsDashboardUiState: OperationsDashboardUiState = {
  mapOpen: false,
  addressFixOrder: null,
}
