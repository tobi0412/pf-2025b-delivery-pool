export type CursorPage<T> = {
  items: T[]
  has_more: boolean
  next_cursor: number | null
}

export function parseCursorPage<T>(payload: unknown): CursorPage<T> {
  if (Array.isArray(payload)) {
    return { items: payload as T[], has_more: false, next_cursor: null }
  }
  if (payload && typeof payload === "object" && "items" in payload) {
    const page = payload as Partial<CursorPage<T>>
    return {
      items: Array.isArray(page.items) ? page.items : [],
      has_more: Boolean(page.has_more),
      next_cursor: page.next_cursor ?? null,
    }
  }
  return { items: [], has_more: false, next_cursor: null }
}

export function appendCursorPage<T extends { id: number }>(
  current: T[],
  page: CursorPage<T>,
): T[] {
  const normalized = parseCursorPage(page)
  const seen = new Set(current.map((item) => item.id))
  const fresh = normalized.items.filter((item) => !seen.has(item.id))
  return [...current, ...fresh]
}
