"use client"

import type { ResolvedMapPosition } from "@/lib/resolve-map-position"
import { apiFetch } from "@/lib/api-client"

/** Si el punto salió por geocode, lo envía al backend solo cuando antes faltaba en BD. */
export async function persistResolvedMapPositionIfNeeded(
  baseUrl: string,
  kind: "business" | "order",
  entityId: number,
  resolved: ResolvedMapPosition | null,
): Promise<void> {
  if (!resolved || resolved.source !== "geocode") return
  await persistBackendCoordsAfterGeocode(
    baseUrl,
    kind,
    entityId,
    resolved.coords[0],
    resolved.coords[1],
  )
}

/** Intenta persistir coords obtenidas por geocode; la API solo las guarda si aún estaban vacías en BD. */
export async function persistBackendCoordsAfterGeocode(
  baseUrl: string,
  kind: "business" | "order",
  entityId: number,
  latitude: number,
  longitude: number,
): Promise<boolean> {
  const path =
    kind === "business"
      ? `/api/businesses/${entityId}/coordinates`
      : `/api/orders/${entityId}/destination-coordinates`
  try {
    const res = await apiFetch(
      path,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ latitude, longitude }),
      },
      { baseUrl },
    )
    if (!res.ok) {
      console.warn("[persist-geocoded-coords]", kind, entityId, res.status)
    }
    return res.ok
  } catch (e) {
    console.warn("[persist-geocoded-coords]", kind, entityId, e)
    return false
  }
}
