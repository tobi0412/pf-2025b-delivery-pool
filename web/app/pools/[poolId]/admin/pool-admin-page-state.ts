import type { ShiftSlotRow } from "@/lib/pool-shift-slot-utils"

export type BusinessRow = { id: number; name: string; pool_id: number | null }

export type PoolAdminPageState = {
  loading: boolean
  error: string | null
  userEmail: string | null
  businesses: BusinessRow[]
  selectedBusinessId: number
  poolName: string
  isAdmin: boolean
  myBusinessIds: number[]
  shiftSlots: ShiftSlotRow[]
}

export type PoolAdminPageAction =
  | { type: "set_loading"; loading: boolean }
  | { type: "set_error"; error: string | null }
  | { type: "set_user_email"; userEmail: string | null }
  | { type: "set_businesses"; businesses: BusinessRow[]; selectedBusinessId: number }
  | { type: "set_selected_business_id"; selectedBusinessId: number }
  | { type: "set_my_business_ids"; myBusinessIds: number[] }
  | {
      type: "load_roster_success"
      poolName: string
      isAdmin: boolean
      shiftSlots: ShiftSlotRow[]
    }
  | { type: "set_shift_slots"; shiftSlots: ShiftSlotRow[] }

export function poolAdminPageReducer(
  state: PoolAdminPageState,
  action: PoolAdminPageAction,
): PoolAdminPageState {
  switch (action.type) {
    case "set_loading":
      return { ...state, loading: action.loading }
    case "set_error":
      return { ...state, error: action.error }
    case "set_user_email":
      return { ...state, userEmail: action.userEmail }
    case "set_businesses":
      return { ...state, businesses: action.businesses, selectedBusinessId: action.selectedBusinessId }
    case "set_selected_business_id":
      return { ...state, selectedBusinessId: action.selectedBusinessId }
    case "set_my_business_ids":
      return { ...state, myBusinessIds: action.myBusinessIds }
    case "load_roster_success":
      return {
        ...state,
        poolName: action.poolName,
        isAdmin: action.isAdmin,
        shiftSlots: action.shiftSlots,
        loading: false,
      }
    case "set_shift_slots":
      return { ...state, shiftSlots: action.shiftSlots }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialPoolAdminPageState: PoolAdminPageState = {
  loading: true,
  error: null,
  userEmail: null,
  businesses: [],
  selectedBusinessId: 0,
  poolName: "",
  isAdmin: false,
  myBusinessIds: [],
  shiftSlots: [],
}
