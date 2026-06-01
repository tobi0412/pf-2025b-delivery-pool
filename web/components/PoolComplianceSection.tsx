"use client"

import { useCallback } from "react"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { InfiniteScrollPanel } from "@/components/InfiniteScrollPanel"
import { PoolSectionTitle } from "@/components/pool/pool-ui"
import {
  complianceEventLabel,
  complianceEventSeverity,
} from "@/lib/compliance-labels"
import type { CursorPage } from "@/lib/cursor-page"
import { useInfiniteScroll } from "@/lib/use-infinite-scroll"
import { ShieldAlert } from "lucide-react"

const PAGE_SIZE = 20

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
  const fetchPage = useCallback(
    async (beforeId: number | null): Promise<CursorPage<ComplianceEvent>> => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE) })
      if (beforeId != null) params.set("before_id", String(beforeId))
      const res = await authFetch(`/api/pools/${poolId}/compliance-events?${params}`)
      if (!res.ok) throw new Error(`Error ${res.status}`)
      return res.json()
    },
    [authFetch, poolId],
  )

  const { items, loading, loadingMore, hasMore, error, loadMore } = useInfiniteScroll({
    fetchPage,
    resetKey: poolId,
  })

  return (
    <section className="space-y-3">
      <PoolSectionTitle icon={ShieldAlert}>Cumplimiento de riders</PoolSectionTitle>
      <Separator />
      {loading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && items.length === 0 && (
        <p className="text-sm text-muted-foreground">Sin eventos registrados.</p>
      )}
      {!loading && items.length > 0 && (
        <InfiniteScrollPanel
          hasMore={hasMore}
          loadingMore={loadingMore}
          onLoadMore={() => void loadMore()}
          className="rounded-lg border border-border/60"
        >
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-sm">
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Evento</th>
                <th className="px-3 py-2 font-medium">Repartidor</th>
                <th className="px-3 py-2 font-medium">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {items.map((e) => {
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
        </InfiniteScrollPanel>
      )}
    </section>
  )
}
