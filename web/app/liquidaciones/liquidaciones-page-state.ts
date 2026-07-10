export type BusinessRow = {
  id: number
  name: string
  pool_id: number | null
}

export type PoolOption = {
  id: number
  name: string
  isAdmin: boolean
  myBusinessIds: number[]
}

export type LiquidacionesPageState = {
  loading: boolean
  error: string | null
  role: "admin" | "business"
  userEmail: string | null
  businesses: BusinessRow[]
  pools: PoolOption[]
  selectedPoolId: number | null
}

export type LiquidacionesPageAction =
  | { type: "set_error"; error: string | null }
  | { type: "set_loading"; loading: boolean }
  | { type: "load_admin_success"; pools: PoolOption[]; selectedPoolId: number | null }
  | {
      type: "load_business_success"
      businesses: BusinessRow[]
      pools: PoolOption[]
      selectedPoolId: number | null
    }
  | { type: "set_selected_pool_id"; selectedPoolId: number | null }

export function liquidacionesPageReducer(
  state: LiquidacionesPageState,
  action: LiquidacionesPageAction,
): LiquidacionesPageState {
  switch (action.type) {
    case "set_error":
      return { ...state, error: action.error }
    case "set_loading":
      return { ...state, loading: action.loading }
    case "load_admin_success":
      return {
        ...state,
        businesses: [],
        role: "admin",
        pools: action.pools,
        selectedPoolId: action.selectedPoolId,
        loading: false,
        error: null,
      }
    case "load_business_success":
      return {
        ...state,
        businesses: action.businesses,
        role: "business",
        pools: action.pools,
        selectedPoolId: action.selectedPoolId,
        loading: false,
        error: null,
      }
    case "set_selected_pool_id":
      return { ...state, selectedPoolId: action.selectedPoolId }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export function createInitialLiquidacionesPageState(
  userEmail: string | null,
  selectedPoolId: number | null,
): LiquidacionesPageState {
  return {
    loading: true,
    error: null,
    role: "business",
    userEmail,
    businesses: [],
    pools: [],
    selectedPoolId,
  }
}
