"use client"

import { useCallback, useEffect, useState } from "react"
import { Separator } from "@/components/ui/separator"
import { PoolSectionTitle, poolListClass, poolListRowClass, poolSectionClass } from "@/components/pool/pool-ui"
import { AlertTriangle } from "lucide-react"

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
    <section className={poolSectionClass}>
      <PoolSectionTitle icon={AlertTriangle}>Incidencias (últimos 30 días)</PoolSectionTitle>
      <Separator />
      {loading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && incidents.length === 0 && (
        <p className="text-sm text-muted-foreground">Sin incidencias en el período.</p>
      )}
      {!loading && incidents.length > 0 && (
        <ul className={poolListClass}>
          {incidents.map((i) => (
            <li key={i.id} className={`${poolListRowClass} flex-col items-start sm:flex-row sm:items-center`}>
              <div>
                <span className="font-medium">{i.code_label ?? i.code}</span>
                <span className="text-muted-foreground">
                  {" · "}
                  Pedido #{i.order_id}
                </span>
              </div>
              <span className="text-xs text-muted-foreground">
                {new Date(i.created_at).toLocaleString("es-AR")}
              </span>
              {i.notes ? <p className="w-full text-xs text-muted-foreground">{i.notes}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
