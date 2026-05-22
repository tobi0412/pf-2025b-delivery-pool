"use client"

import { useCallback, useEffect, useState } from "react"
import { Card } from "@/components/ui/card"

type Incident = {
  id: number
  order_id: number
  rider_id: number
  code: string
  code_label?: string | null
  notes: string | null
  created_at: string
}

type Props = {
  poolId: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
}

export default function PoolIncidentsSection({ poolId, authFetch }: Props) {
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const end = new Date()
      const start = new Date()
      start.setDate(start.getDate() - 30)
      const params = new URLSearchParams({
        period_start: start.toISOString(),
        period_end: end.toISOString(),
      })
      const res = await authFetch(`/api/pools/${poolId}/incidents?${params}`)
      if (!res.ok) {
        throw new Error(`Error ${res.status}`)
      }
      setIncidents(await res.json())
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar incidencias")
    } finally {
      setLoading(false)
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <Card className="p-4 space-y-3">
      <h3 className="text-lg font-semibold">Incidencias (últimos 30 días)</h3>
      {loading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && incidents.length === 0 && (
        <p className="text-sm text-muted-foreground">Sin incidencias en el período.</p>
      )}
      {!loading && incidents.length > 0 && (
        <ul className="space-y-2 text-sm">
          {incidents.map((i) => (
            <li key={i.id} className="rounded border p-2">
              <span className="font-medium">{i.code_label ?? i.code}</span>
              {" · "}
              Pedido #{i.order_id}
              {" · "}
              {new Date(i.created_at).toLocaleString("es-AR")}
              {i.notes ? <p className="text-muted-foreground mt-1">{i.notes}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
