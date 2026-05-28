"use client"

import { useCallback, useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { PoolSectionTitle } from "@/components/pool/pool-ui"
import {
  complianceEventLabel,
  complianceEventSeverity,
} from "@/lib/compliance-labels"
import { ShieldAlert } from "lucide-react"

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

function severityBadgeVariant(severity: ReturnType<typeof complianceEventSeverity>) {
  if (severity === "destructive") return "destructive" as const
  if (severity === "warning") return "secondary" as const
  return "outline" as const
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
    <section className="space-y-3">
      <PoolSectionTitle icon={ShieldAlert}>Cumplimiento de riders</PoolSectionTitle>
      <Separator />
      {loading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && events.length === 0 && (
        <p className="text-sm text-muted-foreground">Sin eventos registrados.</p>
      )}
      {!loading && events.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border/60">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Evento</th>
                <th className="px-3 py-2 font-medium">Repartidor</th>
                <th className="px-3 py-2 font-medium">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => {
                const severity = complianceEventSeverity(e.code)
                return (
                  <tr key={e.id} className="border-b last:border-0">
                    <td className="px-3 py-2">
                      <Badge variant={severityBadgeVariant(severity)} className="font-normal">
                        {complianceEventLabel(e.code)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">{e.rider_name ?? `Repartidor #${e.rider_id}`}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {new Date(e.occurred_at).toLocaleString("es-AR")}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
