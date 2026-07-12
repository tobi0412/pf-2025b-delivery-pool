import { describe, expect, it } from "vitest"
import {
  initialMapViewDataState,
  initialMapViewLoadState,
  mapViewDataReducer,
  mapViewLoadReducer,
} from "@/components/map-view-state"

describe("mapViewLoadReducer", () => {
  it("marca refreshing sin borrar hasLoadedOnce", () => {
    const loaded = mapViewLoadReducer(initialMapViewLoadState, { type: "refresh_success" })
    const next = mapViewLoadReducer(loaded, { type: "refresh_start" })
    expect(next).toEqual({ refreshing: true, hasLoadedOnce: true, error: null })
  })

  it("en error con keepMap conserva el mapa previo", () => {
    const loaded = mapViewLoadReducer(initialMapViewLoadState, { type: "refresh_success" })
    const next = mapViewLoadReducer(loaded, {
      type: "refresh_error",
      error: "falló",
      keepMap: true,
    })
    expect(next).toEqual({ refreshing: false, hasLoadedOnce: true, error: "falló" })
  })

  it("en error sin keepMap no marca hasLoadedOnce", () => {
    const next = mapViewLoadReducer(initialMapViewLoadState, {
      type: "refresh_error",
      error: "falló",
      keepMap: false,
    })
    expect(next).toEqual({ refreshing: false, hasLoadedOnce: false, error: "falló" })
  })
})

describe("mapViewDataReducer", () => {
  it("set_pins sin clearRoutes conserva las rutas previas", () => {
    const withRoutes = mapViewDataReducer(initialMapViewDataState, {
      type: "set_routes",
      routes: [
        {
          from: [-34.6, -58.38],
          to: [-34.61, -58.39],
          positions: [
            [-34.6, -58.38],
            [-34.605, -58.385],
            [-34.61, -58.39],
          ],
          color: "#4f46e5",
        },
      ],
    })

    const next = mapViewDataReducer(withRoutes, {
      type: "set_pins",
      payload: {
        businessLocations: [],
        orderLocations: [],
        poolOverlayLocations: [],
        riderLocations: [{ id: 1, name: "Moto", address: "", position: [-34.6, -58.38], type: "rider" }],
      },
    })

    expect(next.routes).toEqual(withRoutes.routes)
    expect(next.riderLocations).toHaveLength(1)
  })
})
