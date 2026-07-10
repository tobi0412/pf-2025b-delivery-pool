import type { PoolGeoCircle } from "@/lib/public-pool-geo"

export type CreateOrderRequest = {
  description: string
  destinationAddress: string
  destinationLatitude?: number | null
  destinationLongitude?: number | null
  businessId: number
  amount: number
  notes: string | null
  clientPhone: string
  estimatedReadyTime: string
  paymentMethod: "CASH" | "TRANSFER"
}

export type CreateOrderFormState = {
  formData: CreateOrderRequest
  submitting: boolean
  fieldErrors: Record<string, string>
  geocodePendingMessage: string | null
}

export type CreateOrderFormAction =
  | { type: "set_field"; name: keyof CreateOrderRequest; value: CreateOrderRequest[keyof CreateOrderRequest] }
  | { type: "set_destination_place"; address: string; lat: number | null; lon: number | null }
  | { type: "clear_field_error"; name: string }
  | { type: "set_field_errors"; errors: Record<string, string> }
  | { type: "clear_field_errors" }
  | { type: "submit_start" }
  | { type: "submit_end" }
  | { type: "submit_success"; selectedBusinessId: number; geocodePendingMessage: string | null }
  | { type: "reset_form"; selectedBusinessId: number }

export function createInitialCreateOrderFormState(selectedBusinessId: number): CreateOrderFormState {
  return {
    formData: {
      description: "",
      destinationAddress: "",
      destinationLatitude: null,
      destinationLongitude: null,
      businessId: selectedBusinessId,
      amount: 0,
      notes: null,
      clientPhone: "",
      estimatedReadyTime: "",
      paymentMethod: "CASH",
    },
    submitting: false,
    fieldErrors: {},
    geocodePendingMessage: null,
  }
}

export function createOrderFormReducer(
  state: CreateOrderFormState,
  action: CreateOrderFormAction,
): CreateOrderFormState {
  switch (action.type) {
    case "set_field":
      return {
        ...state,
        formData: {
          ...state.formData,
          [action.name]: action.value,
          ...(action.name === "destinationAddress"
            ? { destinationLatitude: null, destinationLongitude: null }
            : {}),
        },
        fieldErrors: state.fieldErrors[action.name]
          ? (() => {
              const next = { ...state.fieldErrors }
              delete next[action.name]
              return next
            })()
          : state.fieldErrors,
      }
    case "set_destination_place":
      return {
        ...state,
        formData: {
          ...state.formData,
          destinationAddress: action.address,
          destinationLatitude: action.lat,
          destinationLongitude: action.lon,
        },
        fieldErrors: state.fieldErrors.destinationAddress
          ? (() => {
              const next = { ...state.fieldErrors }
              delete next.destinationAddress
              return next
            })()
          : state.fieldErrors,
      }
    case "clear_field_error": {
      if (!state.fieldErrors[action.name]) return state
      const next = { ...state.fieldErrors }
      delete next[action.name]
      return { ...state, fieldErrors: next }
    }
    case "set_field_errors":
      return { ...state, fieldErrors: action.errors }
    case "clear_field_errors":
      return { ...state, fieldErrors: {} }
    case "submit_start":
      return { ...state, submitting: true, fieldErrors: {}, geocodePendingMessage: null }
    case "submit_end":
      return { ...state, submitting: false }
    case "submit_success":
      return {
        ...createInitialCreateOrderFormState(action.selectedBusinessId),
        geocodePendingMessage: action.geocodePendingMessage,
      }
    case "reset_form":
      return createInitialCreateOrderFormState(action.selectedBusinessId)
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export type CreateOrderGeoState = {
  businessLocation: { lat: number; lon: number } | null
  poolDestinationFilter: PoolGeoCircle | null
}

export type CreateOrderGeoAction =
  | { type: "reset" }
  | { type: "set_context"; location: { lat: number; lon: number } | null; filter: PoolGeoCircle | null }

export function createOrderGeoReducer(
  state: CreateOrderGeoState,
  action: CreateOrderGeoAction,
): CreateOrderGeoState {
  switch (action.type) {
    case "reset":
      return { businessLocation: null, poolDestinationFilter: null }
    case "set_context":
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

export const initialCreateOrderGeoState: CreateOrderGeoState = {
  businessLocation: null,
  poolDestinationFilter: null,
}
