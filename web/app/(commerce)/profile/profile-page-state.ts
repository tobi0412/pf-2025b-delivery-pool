import type { BusinessDetail } from "@/components/commerce/EditBusinessProfileDialog"

export type AdminProfile = {
  auth_user_id: string
  email: string | null
  name: string | null
  payout_cbu: string | null
  payout_alias: string | null
}

export type ProfilePageState = {
  business: BusinessDetail | null
  adminProfile: AdminProfile | null
  detailLoading: boolean
  editOpen: boolean
  adminEditing: boolean
  adminName: string
  adminCbu: string
  adminAlias: string
  adminError: string | null
}

export type ProfilePageAction =
  | { type: "load_start" }
  | { type: "load_admin_success"; adminProfile: AdminProfile }
  | { type: "load_business_success"; business: BusinessDetail | null }
  | { type: "load_end" }
  | { type: "set_edit_open"; editOpen: boolean }
  | { type: "set_admin_editing"; adminEditing: boolean }
  | { type: "set_admin_name"; adminName: string }
  | { type: "set_admin_cbu"; adminCbu: string }
  | { type: "set_admin_alias"; adminAlias: string }
  | { type: "set_admin_error"; adminError: string | null }
  | { type: "save_admin_success"; adminProfile: AdminProfile }

export function profilePageReducer(state: ProfilePageState, action: ProfilePageAction): ProfilePageState {
  switch (action.type) {
    case "load_start":
      return { ...state, detailLoading: true }
    case "load_admin_success":
      return {
        ...state,
        adminProfile: action.adminProfile,
        adminName: action.adminProfile.name ?? "",
        adminCbu: action.adminProfile.payout_cbu ?? "",
        adminAlias: action.adminProfile.payout_alias ?? "",
        business: null,
      }
    case "load_business_success":
      return { ...state, business: action.business, adminProfile: null }
    case "load_end":
      return { ...state, detailLoading: false }
    case "set_edit_open":
      return { ...state, editOpen: action.editOpen }
    case "set_admin_editing":
      return { ...state, adminEditing: action.adminEditing }
    case "set_admin_name":
      return { ...state, adminName: action.adminName }
    case "set_admin_cbu":
      return { ...state, adminCbu: action.adminCbu }
    case "set_admin_alias":
      return { ...state, adminAlias: action.adminAlias }
    case "set_admin_error":
      return { ...state, adminError: action.adminError }
    case "save_admin_success":
      return {
        ...state,
        adminProfile: action.adminProfile,
        adminEditing: false,
        adminError: null,
      }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialProfilePageState: ProfilePageState = {
  business: null,
  adminProfile: null,
  detailLoading: true,
  editOpen: false,
  adminEditing: false,
  adminName: "",
  adminCbu: "",
  adminAlias: "",
  adminError: null,
}
