"use client"

import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import { parseCursorPage, type CursorPage } from "@/lib/cursor-page"

type Options<T> = {
  fetchPage: (beforeId: number | null) => Promise<CursorPage<T>>
  resetKey?: string | number | null
  enabled?: boolean
}

export function useInfiniteScroll<T extends { id: number }>({
  fetchPage,
  resetKey,
  enabled = true,
}: Options<T>) {
  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nextCursorRef = useRef<number | null>(null)
  const loadingMoreRef = useRef(false)

  const applyPage = useCallback((page: CursorPage<T>, append: boolean) => {
    const normalized = parseCursorPage<T>(page)
    setItems((current) => {
      if (!append) return normalized.items
      const seen = new Set(current.map((item) => item.id))
      const fresh = normalized.items.filter((item) => !seen.has(item.id))
      return [...current, ...fresh]
    })
    setHasMore(normalized.has_more)
    nextCursorRef.current = normalized.next_cursor
  }, [])

  const loadInitial = useCallback(async () => {
    if (!enabled) {
      setItems([])
      setHasMore(false)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    nextCursorRef.current = null
    try {
      const page = parseCursorPage<T>(await fetchPage(null))
      applyPage(page, false)
    } catch (e) {
      setItems([])
      setHasMore(false)
      setError(e instanceof Error ? e.message : "No se pudo cargar")
    } finally {
      setLoading(false)
    }
  }, [applyPage, enabled, fetchPage])

  const loadMore = useCallback(async () => {
    if (!enabled || !hasMore || loadingMoreRef.current || nextCursorRef.current == null) return
    loadingMoreRef.current = true
    setLoadingMore(true)
    setError(null)
    try {
      const page = parseCursorPage<T>(await fetchPage(nextCursorRef.current))
      applyPage(page, true)
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar más")
    } finally {
      loadingMoreRef.current = false
      setLoadingMore(false)
    }
  }, [applyPage, enabled, fetchPage, hasMore])

  useEffect(() => {
    void loadInitial()
  }, [loadInitial, resetKey])

  return {
    items,
    loading,
    loadingMore,
    hasMore,
    error,
    loadMore,
    reload: loadInitial,
  }
}

export function useInfiniteScrollSentinel(
  onLoadMore: () => void,
  enabled: boolean,
  rootRef: RefObject<HTMLElement | null>,
) {
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const root = rootRef.current
    const sentinel = sentinelRef.current
    if (!enabled || !root || !sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMore()
        }
      },
      { root, rootMargin: "120px", threshold: 0 },
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [enabled, onLoadMore, rootRef])

  return sentinelRef
}
