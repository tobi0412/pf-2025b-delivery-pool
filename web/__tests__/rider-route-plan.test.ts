import {
  buildOptimizedRiderStops,
  stopsToRouteSegments,
} from "@/lib/rider-route-plan"

describe("rider-route-plan (web)", () => {
  it("entrega primero si hay pedido en mano cerca y retiro lejos", () => {
    const rider: [number, number] = [-34.6, -58.38]
    const stops = buildOptimizedRiderStops(rider, [
      {
        id: 648,
        status: "IN_TRAVEL",
        businessId: 1,
        businessPosition: [-34.601, -58.381],
        destinationPosition: [-34.602, -58.382],
      },
      {
        id: 647,
        status: "ASSIGNED",
        businessId: 2,
        businessPosition: [-34.75, -58.55],
        destinationPosition: [-34.603, -58.383],
      },
    ])

    expect(stops.map((s) => `${s.kind}:${s.orderIds.join(",")}`)).toEqual([
      "delivery:648",
      "pickup:647",
      "delivery:647",
    ])

    const segs = stopsToRouteSegments(rider, stops, "#3b82f6")
    expect(segs[0]?.to).toEqual([-34.602, -58.382])
  })
})
