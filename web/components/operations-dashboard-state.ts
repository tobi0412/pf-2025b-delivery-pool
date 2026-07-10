import type { ActiveOrder } from "@/lib/active-order"

export type PlanningDiagnostics = {
  ready_orders: number
  riders_in_pool: number
  riders_on_shift: number
  riders_eligible: number
  riders_plannable: number
  can_assign: boolean
  hints: string[]
}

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

export type OperationsDashboardPlanningState = {
  diagnostics: PlanningDiagnostics | null
  loaded: boolean
  retrying: boolean
}

export type OperationsDashboardPlanningAction =
  | { type: "reset" }
  | { type: "load_start" }
  | { type: "load_success"; diagnostics: PlanningDiagnostics | null }
  | { type: "load_end" }
  | { type: "set_retrying"; retrying: boolean }

export function operationsDashboardPlanningReducer(
  state: OperationsDashboardPlanningState,
  action: OperationsDashboardPlanningAction,
): OperationsDashboardPlanningState {
  switch (action.type) {
    case "reset":
      return { diagnostics: null, loaded: false, retrying: false }
    case "load_start":
      return { ...state, loaded: false }
    case "load_success":
      return { ...state, diagnostics: action.diagnostics }
    case "load_end":
      return { ...state, loaded: true }
    case "set_retrying":
      return { ...state, retrying: action.retrying }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialOperationsDashboardPlanningState: OperationsDashboardPlanningState = {
  diagnostics: null,
  loaded: false,
  retrying: false,
}
