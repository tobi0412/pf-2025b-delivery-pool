import { renderHook, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { useInfiniteScroll } from '@/lib/use-infinite-scroll'

describe('useInfiniteScroll', () => {
  it('carga página inicial', async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      items: [{ id: 1 }],
      has_more: true,
      next_cursor: 1,
    })

    const { result } = renderHook(() =>
      useInfiniteScroll({ fetchPage, resetKey: 'a' }),
    )

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.items).toEqual([{ id: 1 }])
    expect(result.current.hasMore).toBe(true)
  })

  it('loadMore agrega items', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce({
        items: [{ id: 1 }],
        has_more: true,
        next_cursor: 1,
      })
      .mockResolvedValueOnce({
        items: [{ id: 2 }],
        has_more: false,
        next_cursor: null,
      })

    const { result } = renderHook(() => useInfiniteScroll({ fetchPage }))

    await waitFor(() => expect(result.current.loading).toBe(false))
    await waitFor(() => expect(result.current.hasMore).toBe(true))
    await result.current.loadMore()
    await waitFor(() => expect(result.current.items.length).toBe(2))
    expect(result.current.items.map((i) => i.id)).toEqual([1, 2])
  })

  it('maneja error en carga', async () => {
    const fetchPage = vi.fn().mockRejectedValue(new Error('boom'))
    const { result } = renderHook(() => useInfiniteScroll({ fetchPage }))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('boom')
    expect(result.current.items).toEqual([])
  })

  it('disabled no carga', async () => {
    const fetchPage = vi.fn()
    const { result } = renderHook(() =>
      useInfiniteScroll({ fetchPage, enabled: false }),
    )

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(fetchPage).not.toHaveBeenCalled()
    expect(result.current.items).toEqual([])
  })
})
