"use client"

import { useRef, type ReactNode } from "react"
import { useInfiniteScrollSentinel } from "@/lib/use-infinite-scroll"
import { cn } from "@/lib/utils"

type Props = {
  children: ReactNode
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
  className?: string
  endMessage?: string
}

export function InfiniteScrollPanel({
  children,
  hasMore,
  loadingMore,
  onLoadMore,
  className,
  endMessage = "Fin del listado",
}: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const sentinelRef = useInfiniteScrollSentinel(onLoadMore, hasMore && !loadingMore, scrollRef)

  return (
    <div ref={scrollRef} className={cn("max-h-[28rem] overflow-y-auto overscroll-contain", className)}>
      {children}
      <div ref={sentinelRef} className="h-px" aria-hidden />
      {loadingMore ? (
        <p className="py-3 text-center text-xs text-muted-foreground">Cargando más…</p>
      ) : null}
      {!hasMore && !loadingMore ? (
        <p className="py-3 text-center text-xs text-muted-foreground">{endMessage}</p>
      ) : null}
    </div>
  )
}
