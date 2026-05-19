"use client"

import { useCallback, useEffect, useState } from "react"
import { Card } from "@/components/ui/card"

type ComplianceEvent = {
  id: number
  rider_id: number
  rider_name: string | null
  code: string
  occurred_at: string
  metadata_json: string | null
}

type Props = {
  poolId: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
}

export default function PoolComplianceSection({ poolId, authFetch }: Props) {
  const [events, setEvents] = useState<ComplianceEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await authFetch(`/api/pools/${poolId}/compliance-events?limit=30`)
      if (!res.ok) throw new Error(`Error ${res.status}`)
      setEvents(await res.json())
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar eventos")
    } finally {
      setLoading(false)
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <Card className="p-4 space-y-3">
      <h3 className="text-lg font-semibold">Cumplimiento de riders</h3>
      {loading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && events.length === 0 && (
        <p className="text-sm text-muted-foreground">Sin eventos registrados.</p>
      )}
      {!loading && events.length > 0 && (
        <ul className="space-y-2 text-sm max-h-48 overflow-y-auto">
          {events.map((e) => (
            <li key={e.id} className="rounded border px-2 py-1.5">
              <span className="font-medium">{e.code}</span>
              {" · "}
              {e.rider_name ?? `Rider #${e.rider_id}`}
              {" · "}
              {new Date(e.occurred_at).toLocaleString("es-AR")}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
