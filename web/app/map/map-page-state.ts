import type { MapLocation, Route } from "@/components/Map"

export type MapPageDataState = {
  currentLocation: { lat: number; lon: number } | null
  businessLocations: MapLocation[]
  orderLocations: MapLocation[]
  riderLocations: MapLocation[]
  routes: Route[]
  mapCenter: [number, number]
  mapZoom: number
}

export type MapPageUiState = {
  loading: boolean
  error: string | null
}

export type MapPageDataAction =
  | { type: "set_current_location"; currentLocation: { lat: number; lon: number } | null }
  | {
      type: "set_map_data"
      businessLocations: MapLocation[]
      orderLocations: MapLocation[]
      riderLocations: MapLocation[]
      routes: Route[]
      mapCenter: [number, number]
      mapZoom: number
    }

export type MapPageUiAction =
  | { type: "set_loading"; loading: boolean }
  | { type: "set_error"; error: string | null }

export function mapPageDataReducer(state: MapPageDataState, action: MapPageDataAction): MapPageDataState {
  switch (action.type) {
    case "set_current_location":
      return { ...state, currentLocation: action.currentLocation }
    case "set_map_data":
      return {
        ...state,
        businessLocations: action.businessLocations,
        orderLocations: action.orderLocations,
        riderLocations: action.riderLocations,
        routes: action.routes,
        mapCenter: action.mapCenter,
        mapZoom: action.mapZoom,
      }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export function mapPageUiReducer(state: MapPageUiState, action: MapPageUiAction): MapPageUiState {
  switch (action.type) {
    case "set_loading":
      return { ...state, loading: action.loading }
    case "set_error":
      return { ...state, error: action.error }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialMapPageDataState: MapPageDataState = {
  currentLocation: null,
  businessLocations: [],
  orderLocations: [],
  riderLocations: [],
  routes: [],
  mapCenter: [-34.6037, -58.3816],
  mapZoom: 12,
}

export const initialMapPageUiState: MapPageUiState = {
  loading: true,
  error: null,
}
