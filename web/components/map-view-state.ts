import type { MapLocation, Route } from "@/components/Map"

export type MapViewLoadState = {
  loading: boolean
  error: string | null
}

export type MapViewLoadAction =
  | { type: "load_start" }
  | { type: "load_success" }
  | { type: "load_error"; error: string }

export function mapViewLoadReducer(state: MapViewLoadState, action: MapViewLoadAction): MapViewLoadState {
  switch (action.type) {
    case "load_start":
      return { loading: true, error: null }
    case "load_success":
      return { loading: false, error: null }
    case "load_error":
      return { loading: false, error: action.error }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialMapViewLoadState: MapViewLoadState = {
  loading: true,
  error: null,
}

export type MapViewDataState = {
  businessLocations: MapLocation[]
  orderLocations: MapLocation[]
  poolOverlayLocations: MapLocation[]
  riderLocations: MapLocation[]
  routes: Route[]
  mapCenter: [number, number]
  mapZoom: number
}

export type MapViewDataAction =
  | { type: "set_data"; payload: Omit<MapViewDataState, "mapCenter" | "mapZoom"> & { mapCenter?: [number, number]; mapZoom?: number } }
  | { type: "reset_locations" }

export function mapViewDataReducer(state: MapViewDataState, action: MapViewDataAction): MapViewDataState {
  switch (action.type) {
    case "set_data":
      return {
        businessLocations: action.payload.businessLocations,
        orderLocations: action.payload.orderLocations,
        poolOverlayLocations: action.payload.poolOverlayLocations,
        riderLocations: action.payload.riderLocations,
        routes: action.payload.routes,
        mapCenter: action.payload.mapCenter ?? state.mapCenter,
        mapZoom: action.payload.mapZoom ?? state.mapZoom,
      }
    case "reset_locations":
      return {
        ...state,
        businessLocations: [],
        orderLocations: [],
        poolOverlayLocations: [],
        riderLocations: [],
        routes: [],
      }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialMapViewDataState: MapViewDataState = {
  businessLocations: [],
  orderLocations: [],
  poolOverlayLocations: [],
  riderLocations: [],
  routes: [],
  mapCenter: [-34.6037, -58.3816],
  mapZoom: 12,
}
