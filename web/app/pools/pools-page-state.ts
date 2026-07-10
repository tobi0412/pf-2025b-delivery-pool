import type {
  PoolRosterApi,
  ShiftHistoryRow,
  ShiftReservationRow,
} from "@/components/PoolWorkspace"
import type { ShiftSlotRow } from "@/lib/pool-shift-slot-utils"

export type BusinessRow = {
  id: number
  name: string
  address: string
  pool_id: number | null
}

export type PoolRow = {
  id: number
  name: string
}

export type InviteInfo = { token: string; expires_at: string; invitee_type: string }
export type RiderInviteInfo = { token: string; expires_at: string }
export type RemovalTarget = {
  poolId: number
  kind: "rider" | "business"
  memberId: number
}

export type PoolsDataState = {
  userEmail: string | null
  isAdmin: boolean
  businesses: BusinessRow[]
  adminPools: PoolRow[]
  rosters: Record<number, PoolRosterApi>
  shiftSlots: Record<number, ShiftSlotRow[]>
  shiftBookings: Record<number, ShiftReservationRow[]>
  shiftHistory: Record<number, ShiftHistoryRow[]>
  selectedBusinessId: number
  selectedPoolId: number | null
}

export type PoolsUiState = {
  loading: boolean
  error: string | null
  busy: boolean
  createOpen: boolean
  inviteByPool: Record<number, InviteInfo | null>
  riderInviteByPool: Record<number, RiderInviteInfo | null>
  leaveBizChoiceByPool: Record<number, number | "">
  inviteNotice: string | null
  removalTarget: RemovalTarget | null
  removalReason: "OPERATIONAL" | "FRAUD"
}

export type PoolsDataAction =
  | { type: "set_user_email"; userEmail: string | null }
  | { type: "set_is_admin"; isAdmin: boolean }
  | { type: "set_businesses"; businesses: BusinessRow[]; selectedBusinessId: number }
  | { type: "set_admin_pools"; adminPools: PoolRow[] }
  | {
      type: "set_pool_maps"
      rosters: Record<number, PoolRosterApi>
      shiftSlots: Record<number, ShiftSlotRow[]>
      shiftBookings: Record<number, ShiftReservationRow[]>
      shiftHistory: Record<number, ShiftHistoryRow[]>
    }
  | { type: "set_selected_business_id"; selectedBusinessId: number }
  | { type: "set_selected_pool_id"; selectedPoolId: number | null }
  | { type: "clear_admin_businesses" }

export type PoolsUiAction =
  | { type: "set_loading"; loading: boolean }
  | { type: "set_error"; error: string | null }
  | { type: "set_busy"; busy: boolean }
  | { type: "set_create_open"; createOpen: boolean }
  | { type: "set_invite_by_pool"; poolId: number; invite: InviteInfo | null }
  | { type: "set_rider_invite_by_pool"; poolId: number; invite: RiderInviteInfo | null }
  | { type: "set_leave_biz_choice"; poolId: number; businessId: number | "" }
  | { type: "clear_pool_invites"; poolId: number }
  | { type: "set_invite_notice"; inviteNotice: string | null }
  | { type: "set_removal_target"; removalTarget: RemovalTarget | null }
  | { type: "set_removal_reason"; removalReason: "OPERATIONAL" | "FRAUD" }
  | { type: "operation_start" }
  | { type: "operation_end" }
  | { type: "confirm_removal_reset" }

export function poolsDataReducer(state: PoolsDataState, action: PoolsDataAction): PoolsDataState {
  switch (action.type) {
    case "set_user_email":
      return { ...state, userEmail: action.userEmail }
    case "set_is_admin":
      return { ...state, isAdmin: action.isAdmin }
    case "set_businesses":
      return { ...state, businesses: action.businesses, selectedBusinessId: action.selectedBusinessId }
    case "set_admin_pools":
      return { ...state, adminPools: action.adminPools }
    case "set_pool_maps":
      return {
        ...state,
        rosters: action.rosters,
        shiftSlots: action.shiftSlots,
        shiftBookings: action.shiftBookings,
        shiftHistory: action.shiftHistory,
      }
    case "set_selected_business_id":
      return { ...state, selectedBusinessId: action.selectedBusinessId }
    case "set_selected_pool_id":
      return { ...state, selectedPoolId: action.selectedPoolId }
    case "clear_admin_businesses":
      return { ...state, businesses: [], selectedBusinessId: 0, adminPools: [] }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export function poolsUiReducer(state: PoolsUiState, action: PoolsUiAction): PoolsUiState {
  switch (action.type) {
    case "set_loading":
      return { ...state, loading: action.loading }
    case "set_error":
      return { ...state, error: action.error }
    case "set_busy":
      return { ...state, busy: action.busy }
    case "set_create_open":
      return { ...state, createOpen: action.createOpen }
    case "set_invite_by_pool":
      return {
        ...state,
        inviteByPool: { ...state.inviteByPool, [action.poolId]: action.invite },
      }
    case "set_rider_invite_by_pool":
      return {
        ...state,
        riderInviteByPool: { ...state.riderInviteByPool, [action.poolId]: action.invite },
      }
    case "set_leave_biz_choice":
      return {
        ...state,
        leaveBizChoiceByPool: { ...state.leaveBizChoiceByPool, [action.poolId]: action.businessId },
      }
    case "clear_pool_invites": {
      const inviteByPool = { ...state.inviteByPool }
      const riderInviteByPool = { ...state.riderInviteByPool }
      const leaveBizChoiceByPool = { ...state.leaveBizChoiceByPool }
      delete inviteByPool[action.poolId]
      delete riderInviteByPool[action.poolId]
      delete leaveBizChoiceByPool[action.poolId]
      return { ...state, inviteByPool, riderInviteByPool, leaveBizChoiceByPool }
    }
    case "set_invite_notice":
      return { ...state, inviteNotice: action.inviteNotice }
    case "set_removal_target":
      return { ...state, removalTarget: action.removalTarget }
    case "set_removal_reason":
      return { ...state, removalReason: action.removalReason }
    case "operation_start":
      return { ...state, busy: true, error: null, inviteNotice: null }
    case "operation_end":
      return { ...state, busy: false }
    case "confirm_removal_reset":
      return { ...state, removalTarget: null, removalReason: "OPERATIONAL" }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialPoolsDataState: PoolsDataState = {
  userEmail: null,
  isAdmin: false,
  businesses: [],
  adminPools: [],
  rosters: {},
  shiftSlots: {},
  shiftBookings: {},
  shiftHistory: {},
  selectedBusinessId: 0,
  selectedPoolId: null,
}

export const initialPoolsUiState: PoolsUiState = {
  loading: true,
  error: null,
  busy: false,
  createOpen: false,
  inviteByPool: {},
  riderInviteByPool: {},
  leaveBizChoiceByPool: {},
  inviteNotice: null,
  removalTarget: null,
  removalReason: "OPERATIONAL",
}
