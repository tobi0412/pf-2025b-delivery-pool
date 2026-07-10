import { describe, expect, it } from "vitest"
import {
  initialMapViewLoadState,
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
