import type { MapLocation, Route } from "@/components/Map"

export type MapViewLoadState = {
  /** True while a background fetch is in flight. Never hides the map. */
  refreshing: boolean
  /** True after at least one successful data swap. */
  hasLoadedOnce: boolean
  error: string | null
}

export type MapViewLoadAction =
  | { type: "refresh_start" }
  | { type: "refresh_success" }
  | { type: "refresh_error"; error: string; keepMap: boolean }

export function mapViewLoadReducer(state: MapViewLoadState, action: MapViewLoadAction): MapViewLoadState {
  switch (action.type) {
    case "refresh_start":
      return { ...state, refreshing: true, error: null }
    case "refresh_success":
      return { refreshing: false, hasLoadedOnce: true, error: null }
    case "refresh_error":
      return {
        refreshing: false,
        hasLoadedOnce: action.keepMap ? state.hasLoadedOnce : false,
        error: action.error,
      }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export const initialMapViewLoadState: MapViewLoadState = {
  refreshing: false,
  hasLoadedOnce: false,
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

export type MapViewPinsPayload = {
  businessLocations: MapLocation[]
  orderLocations: MapLocation[]
  poolOverlayLocations: MapLocation[]
  riderLocations: MapLocation[]
  mapCenter?: [number, number]
  mapZoom?: number
  /** When true, clears routes so stale polylines don't linger over new pins. */
  clearRoutes?: boolean
}

export type MapViewDataAction =
  | {
      type: "set_data"
      payload: Omit<MapViewDataState, "mapCenter" | "mapZoom"> & {
        mapCenter?: [number, number]
        mapZoom?: number
      }
    }
  | { type: "set_pins"; payload: MapViewPinsPayload }
  | { type: "set_routes"; routes: Route[] }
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
    case "set_pins":
      return {
        ...state,
        businessLocations: action.payload.businessLocations,
        orderLocations: action.payload.orderLocations,
        poolOverlayLocations: action.payload.poolOverlayLocations,
        riderLocations: action.payload.riderLocations,
        routes: action.payload.clearRoutes ? [] : state.routes,
        mapCenter: action.payload.mapCenter ?? state.mapCenter,
        mapZoom: action.payload.mapZoom ?? state.mapZoom,
      }
    case "set_routes":
      return { ...state, routes: action.routes }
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
