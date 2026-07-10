export type VehicleType = "BIKE" | "MOTORCYCLE" | "CAR"

export type Rider = {
  id: number
  first_name: string
  surname: string
  email: string
  phone: string
  identification: string
  type: VehicleType
  license_plate: string
  on_shift?: boolean
  active: boolean
  latitude?: number | null
  longitude?: number | null
}

export type RidersPageState = {
  riders: Rider[]
  loading: boolean
  error: string | null
  selectedRider: Rider | null
  locationDialogOpen: boolean
  locationForm: { latitude: string; longitude: string }
  updatingLocation: boolean
}

export type RidersPageAction =
  | { type: "load_start" }
  | { type: "load_success"; riders: Rider[] }
  | { type: "load_error"; error: string }
  | { type: "load_end" }
  | { type: "set_error"; error: string | null }
  | { type: "open_location_dialog"; rider: Rider }
  | { type: "set_location_dialog_open"; open: boolean }
  | { type: "set_location_form"; latitude: string; longitude: string }
  | { type: "reset_location_form" }
  | { type: "update_location_start" }
  | { type: "update_location_success"; rider: Rider }
  | { type: "update_location_end" }

export function ridersPageReducer(state: RidersPageState, action: RidersPageAction): RidersPageState {
  switch (action.type) {
    case "load_start":
      return { ...state, loading: true, error: null }
    case "load_success":
      return { ...state, riders: action.riders }
    case "load_error":
      return { ...state, error: action.error }
    case "load_end":
      return { ...state, loading: false }
    case "set_error":
      return { ...state, error: action.error }
    case "open_location_dialog":
      return {
        ...state,
        selectedRider: action.rider,
        locationForm: {
          latitude: action.rider.latitude?.toString() ?? "",
          longitude: action.rider.longitude?.toString() ?? "",
        },
        locationDialogOpen: true,
      }
    case "set_location_dialog_open":
      return { ...state, locationDialogOpen: action.open }
    case "set_location_form":
      return {
        ...state,
        locationForm: { latitude: action.latitude, longitude: action.longitude },
      }
    case "reset_location_form":
      return {
        ...state,
        locationForm: { latitude: "", longitude: "" },
        selectedRider: null,
      }
    case "update_location_start":
      return { ...state, updatingLocation: true, error: null }
    case "update_location_success":
      return {
        ...state,
        riders: state.riders.map((r) => (r.id === action.rider.id ? action.rider : r)),
        locationDialogOpen: false,
        selectedRider: null,
        locationForm: { latitude: "", longitude: "" },
        updatingLocation: false,
      }
    case "update_location_end":
      return { ...state, updatingLocation: false }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialRidersPageState: RidersPageState = {
  riders: [],
  loading: true,
  error: null,
  selectedRider: null,
  locationDialogOpen: false,
  locationForm: { latitude: "", longitude: "" },
  updatingLocation: false,
}
