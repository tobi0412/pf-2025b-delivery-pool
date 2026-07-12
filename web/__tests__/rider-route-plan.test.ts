import {
  buildOptimizedRiderStops,
  buildRiderRoutePaint,
  stopsToRouteSegments,
} from "@/lib/rider-route-plan"

describe("rider-route-plan (web)", () => {
  it("entrega primero si hay pedido en mano cerca y retiro lejos", () => {
    const rider: [number, number] = [-34.6, -58.38]
    const orders = [
      {
        id: 648,
        status: "IN_TRAVEL" as const,
        businessId: 1,
        businessPosition: [-34.601, -58.381] as [number, number],
        destinationPosition: [-34.602, -58.382] as [number, number],
      },
      {
        id: 647,
        status: "ASSIGNED" as const,
        businessId: 2,
        businessPosition: [-34.75, -58.55] as [number, number],
        destinationPosition: [-34.603, -58.383] as [number, number],
      },
    ]

    const stops = buildOptimizedRiderStops(rider, orders)
    expect(stops.map((s) => `${s.kind}:${s.orderIds.join(",")}`)).toEqual([
      "delivery:648",
      "pickup:647",
      "delivery:647",
    ])

    const segs = stopsToRouteSegments(rider, stops)
    expect(segs[0]?.to).toEqual([-34.602, -58.382])
    expect(segs[0]?.color).toBe("#4f46e5")
    expect(segs[1]?.color).toBe("#10b981")

    const paint = buildRiderRoutePaint(5, rider, orders)
    expect(paint.stopPins.map((p) => p.sequence)).toEqual([1, 2, 3])
    expect(paint.stopPins[0]?.kind).toBe("delivery")
    expect(paint.coveredOrderIds.has(648)).toBe(true)
    expect(paint.coveredBusinessIds.has(2)).toBe(true)
  })
})
