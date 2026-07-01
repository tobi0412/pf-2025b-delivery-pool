"use client"

import { useCallback, useMemo } from "react"
import { Separator } from "@/components/ui/separator"
import { InfiniteScrollPanel } from "@/components/InfiniteScrollPanel"
import { PoolSectionTitle, poolListClass, poolListRowClass, poolSectionClass } from "@/components/pool/pool-ui"
import type { CursorPage } from "@/lib/cursor-page"
import { useInfiniteScroll } from "@/lib/use-infinite-scroll"
import { AlertTriangle } from "lucide-react"

const PAGE_SIZE = 20

type Incident = {
  id: number
  order_id: number
  rider_id: number
  code: string
  code_label?: string | null
  notes: string | null
  created_at: string
  outcome?: string | null
  order_status_after?: string | null
  requires_return?: boolean | null
}

type Props = {
  poolId: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
}

export default function PoolIncidentsSection({ poolId, authFetch }: Props) {
  const periodParams = useMemo(() => {
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - 30)
    return {
      period_start: start.toISOString(),
      period_end: end.toISOString(),
    }
  }, [])

  const fetchPage = useCallback(
    async (beforeId: number | null): Promise<CursorPage<Incident>> => {
      const params = new URLSearchParams({
        ...periodParams,
        limit: String(PAGE_SIZE),
      })
      if (beforeId != null) params.set("before_id", String(beforeId))
      const res = await authFetch(`/api/pools/${poolId}/incidents?${params}`)
      if (!res.ok) throw new Error(`Error ${res.status}`)
      return res.json()
    },
    [authFetch, periodParams, poolId],
  )

  const { items, loading, loadingMore, hasMore, error, loadMore } = useInfiniteScroll({
    fetchPage,
    resetKey: poolId,
  })

  return (
    <section className={poolSectionClass}>
      <PoolSectionTitle icon={AlertTriangle}>Incidencias (últimos 30 días)</PoolSectionTitle>
      <Separator />
      {loading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && items.length === 0 && (
        <p className="text-sm text-muted-foreground">Sin incidencias en el período.</p>
      )}
      {!loading && items.length > 0 && (
        <InfiniteScrollPanel
          hasMore={hasMore}
          loadingMore={loadingMore}
          onLoadMore={() => void loadMore()}
          className="rounded-lg border border-border/60 px-1"
        >
          <ul className={poolListClass}>
            {items.map((i) => (
              <li
                key={i.id}
                className={`${poolListRowClass} flex-col items-start sm:flex-row sm:items-center`}
              >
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
                {i.outcome ? (
                  <p className="w-full text-xs text-muted-foreground">
                    Resultado: {i.outcome}
                    {i.order_status_after ? ` → ${i.order_status_after}` : ""}
                    {i.requires_return ? " · devolución pendiente" : ""}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </InfiniteScrollPanel>
      )}
    </section>
  )
}
