import type { PoolGeoCircle } from "@/lib/public-pool-geo"

export type CorrectOrderAddressFormState = {
  address: string
  lat: number | null
  lon: number | null
  submitting: boolean
  error: string | null
}

export type CorrectOrderAddressFormAction =
  | { type: "reset_from_order"; address: string; lat: number | null; lon: number | null }
  | { type: "set_address"; address: string; lat: number | null; lon: number | null }
  | { type: "set_place"; address: string; lat: number | null; lon: number | null }
  | { type: "set_manual_address"; address: string }
  | { type: "submit_start" }
  | { type: "submit_end" }
  | { type: "set_error"; error: string | null }

export function correctOrderAddressFormReducer(
  state: CorrectOrderAddressFormState,
  action: CorrectOrderAddressFormAction,
): CorrectOrderAddressFormState {
  switch (action.type) {
    case "reset_from_order":
      return {
        ...state,
        address: action.address,
        lat: action.lat,
        lon: action.lon,
        error: null,
      }
    case "set_address":
      return {
        ...state,
        address: action.address,
        lat: action.lat,
        lon: action.lon,
        error: null,
      }
    case "set_place":
      return {
        ...state,
        address: action.address,
        lat: action.lat,
        lon: action.lon,
        error: null,
      }
    case "set_manual_address":
      return { ...state, address: action.address, lat: null, lon: null, error: null }
    case "submit_start":
      return { ...state, submitting: true, error: null }
    case "submit_end":
      return { ...state, submitting: false }
    case "set_error":
      return { ...state, error: action.error }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export function createInitialCorrectOrderAddressFormState(
  address: string,
  lat: number | null,
  lon: number | null,
): CorrectOrderAddressFormState {
  return {
    address,
    lat,
    lon,
    submitting: false,
    error: null,
  }
}

export type CorrectOrderAddressGeoState = {
  businessLocation: { lat: number; lon: number } | null
  poolDestinationFilter: PoolGeoCircle | null
}

export type CorrectOrderAddressGeoAction =
  | { type: "reset" }
  | { type: "set_business_location"; location: { lat: number; lon: number } | null }
  | { type: "set_pool_filter"; filter: PoolGeoCircle | null }
  | { type: "set_business_context"; location: { lat: number; lon: number } | null; filter: PoolGeoCircle | null }

export function correctOrderAddressGeoReducer(
  state: CorrectOrderAddressGeoState,
  action: CorrectOrderAddressGeoAction,
): CorrectOrderAddressGeoState {
  switch (action.type) {
    case "reset":
      return { businessLocation: null, poolDestinationFilter: null }
    case "set_business_location":
      return { ...state, businessLocation: action.location }
    case "set_pool_filter":
      return { ...state, poolDestinationFilter: action.filter }
    case "set_business_context":
      return {
        businessLocation: action.location,
        poolDestinationFilter: action.filter,
      }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialCorrectOrderAddressGeoState: CorrectOrderAddressGeoState = {
  businessLocation: null,
  poolDestinationFilter: null,
}
