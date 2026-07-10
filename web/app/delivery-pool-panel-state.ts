import type { ActiveOrder, ActiveOrderBusiness } from "@/lib/active-order"
import type { AuthUser } from "@/lib/supabase/browser-auth-types"
import type { PoolGeoCircle } from "@/lib/public-pool-geo"

export type DeliveryPoolPanelDataState = {
  user: AuthUser | null
  businesses: ActiveOrderBusiness[]
  activeOrders: ActiveOrder[]
  selectedBusinessId: number
  poolOnboardingFilterCircle: PoolGeoCircle | null
}

export type DeliveryPoolPanelUiState = {
  loading: boolean
  error: string | null
  mapRefreshKey: number
  createOrderOpen: boolean
  orderToCancel: ActiveOrder | null
  cancellingOrder: boolean
  settlementNotice: string | null
  settlementsRefreshKey: number
  markingReadyOrderId: number | null
}

export type DeliveryPoolPanelDataAction =
  | { type: "set_user"; user: AuthUser | null }
  | { type: "set_businesses"; businesses: ActiveOrderBusiness[] }
  | { type: "set_active_orders"; activeOrders: ActiveOrder[] }
  | { type: "set_selected_business_id"; selectedBusinessId: number }
  | { type: "set_pool_onboarding_filter_circle"; poolOnboardingFilterCircle: PoolGeoCircle | null }
  | {
      type: "load_success"
      businesses: ActiveOrderBusiness[]
      activeOrders: ActiveOrder[]
      selectedBusinessId: number
    }
  | { type: "onboarding_success"; businesses: ActiveOrderBusiness[]; activeOrders: ActiveOrder[] }

export type DeliveryPoolPanelUiAction =
  | { type: "set_loading"; loading: boolean }
  | { type: "set_error"; error: string | null }
  | { type: "load_start" }
  | { type: "load_end" }
  | { type: "increment_map_refresh_key" }
  | { type: "increment_settlements_refresh_key" }
  | { type: "set_create_order_open"; createOrderOpen: boolean }
  | { type: "set_order_to_cancel"; orderToCancel: ActiveOrder | null }
  | { type: "set_cancelling_order"; cancellingOrder: boolean }
  | { type: "set_settlement_notice"; settlementNotice: string | null }
  | { type: "set_marking_ready_order_id"; markingReadyOrderId: number | null }
  | { type: "mark_ready_start"; orderId: number }
  | { type: "mark_ready_end" }
  | { type: "cancel_order_start" }
  | { type: "cancel_order_success" }
  | { type: "cancel_order_end" }

export function deliveryPoolPanelDataReducer(
  state: DeliveryPoolPanelDataState,
  action: DeliveryPoolPanelDataAction,
): DeliveryPoolPanelDataState {
  switch (action.type) {
    case "set_user":
      return { ...state, user: action.user }
    case "set_businesses":
      return { ...state, businesses: action.businesses }
    case "set_active_orders":
      return { ...state, activeOrders: action.activeOrders }
    case "set_selected_business_id":
      return { ...state, selectedBusinessId: action.selectedBusinessId }
    case "set_pool_onboarding_filter_circle":
      return { ...state, poolOnboardingFilterCircle: action.poolOnboardingFilterCircle }
    case "load_success":
      return {
        ...state,
        businesses: action.businesses,
        activeOrders: action.activeOrders,
        selectedBusinessId: action.selectedBusinessId,
      }
    case "onboarding_success":
      return {
        ...state,
        businesses: action.businesses,
        activeOrders: action.activeOrders,
        selectedBusinessId: action.businesses.length > 0 ? action.businesses[0].id : 0,
      }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export function deliveryPoolPanelUiReducer(
  state: DeliveryPoolPanelUiState,
  action: DeliveryPoolPanelUiAction,
): DeliveryPoolPanelUiState {
  switch (action.type) {
    case "set_loading":
      return { ...state, loading: action.loading }
    case "set_error":
      return { ...state, error: action.error }
    case "load_start":
      return { ...state, loading: true, error: null }
    case "load_end":
      return { ...state, loading: false }
    case "increment_map_refresh_key":
      return { ...state, mapRefreshKey: state.mapRefreshKey + 1 }
    case "increment_settlements_refresh_key":
      return { ...state, settlementsRefreshKey: state.settlementsRefreshKey + 1 }
    case "set_create_order_open":
      return { ...state, createOrderOpen: action.createOrderOpen }
    case "set_order_to_cancel":
      return { ...state, orderToCancel: action.orderToCancel }
    case "set_cancelling_order":
      return { ...state, cancellingOrder: action.cancellingOrder }
    case "set_settlement_notice":
      return { ...state, settlementNotice: action.settlementNotice }
    case "set_marking_ready_order_id":
      return { ...state, markingReadyOrderId: action.markingReadyOrderId }
    case "mark_ready_start":
      return { ...state, markingReadyOrderId: action.orderId, error: null }
    case "mark_ready_end":
      return { ...state, markingReadyOrderId: null }
    case "cancel_order_start":
      return { ...state, cancellingOrder: true, error: null }
    case "cancel_order_success":
      return { ...state, orderToCancel: null }
    case "cancel_order_end":
      return { ...state, cancellingOrder: false }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export function createInitialDeliveryPoolPanelDataState(initialUser: AuthUser): DeliveryPoolPanelDataState {
  return {
    user: initialUser,
    businesses: [],
    activeOrders: [],
    selectedBusinessId: 0,
    poolOnboardingFilterCircle: null,
  }
}

export const initialDeliveryPoolPanelUiState: DeliveryPoolPanelUiState = {
  loading: true,
  error: null,
  mapRefreshKey: 0,
  createOrderOpen: false,
  orderToCancel: null,
  cancellingOrder: false,
  settlementNotice: null,
  settlementsRefreshKey: 0,
  markingReadyOrderId: null,
}
