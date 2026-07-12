import type { HistoryOrder } from "@/components/commerce/HistoryOrderCard"

export type StatusFilter =
  | "delivered"
  | "cancelled"
  | "active"
  | "all"
  | "PENDING"
  | "READY"
  | "ASSIGNED"
  | "IN_TRAVEL"
  | "DELIVERED"
  | "CANCELLED"

export type SortOption = "date_desc" | "date_asc" | "amount_desc" | "amount_asc"

export type OrderHistoryPageState = {
  ordersLoading: boolean
  error: string | null
  orders: HistoryOrder[]
  statusFilter: StatusFilter
  sort: SortOption
  search: string
  page: number
  totalPages: number
  totalElements: number
}

export type OrderHistoryPageAction =
  | { type: "set_orders_loading"; ordersLoading: boolean }
  | { type: "set_error"; error: string | null }
  | {
      type: "load_success"
      orders: HistoryOrder[]
      totalPages: number
      totalElements: number
    }
  | { type: "load_failure"; error: string }
  | { type: "set_status_filter"; statusFilter: StatusFilter }
  | { type: "set_sort"; sort: SortOption }
  | { type: "set_search"; search: string }
  | { type: "set_page"; page: number }
  | { type: "reset_for_business" }

export function orderHistoryPageReducer(
  state: OrderHistoryPageState,
  action: OrderHistoryPageAction,
): OrderHistoryPageState {
  switch (action.type) {
    case "set_orders_loading":
      return { ...state, ordersLoading: action.ordersLoading }
    case "set_error":
      return { ...state, error: action.error }
    case "load_success":
      return {
        ...state,
        orders: action.orders,
        totalPages: action.totalPages,
        totalElements: action.totalElements,
        error: null,
      }
    case "load_failure":
      return {
        ...state,
        orders: [],
        totalPages: 0,
        totalElements: 0,
        error: action.error,
      }
    case "set_status_filter":
      return { ...state, statusFilter: action.statusFilter, page: 0 }
    case "set_sort":
      return { ...state, sort: action.sort, page: 0 }
    case "set_search":
      if (state.search === action.search) {
        return state
      }
      return { ...state, search: action.search, page: 0 }
    case "set_page":
      return { ...state, page: action.page }
    case "reset_for_business":
      return { ...state, page: 0, orders: [], totalPages: 0, totalElements: 0, error: null }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialOrderHistoryPageState: OrderHistoryPageState = {
  ordersLoading: false,
  error: null,
  orders: [],
  statusFilter: "delivered",
  sort: "date_desc",
  search: "",
  page: 0,
  totalPages: 0,
  totalElements: 0,
}
