import { vi } from 'vitest'
import { fetchPoolMapContext } from '@/lib/pool-map-context'

const apiFetch = vi.fn()

vi.mock('@/lib/api-client', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}))

describe('fetchPoolMapContext', () => {
  beforeEach(() => {
    apiFetch.mockReset()
  })

  it('devuelve contexto parseado', async () => {
    const ctx = { pool_id: 1, locale_pins: [], stop_pins: [] }
    apiFetch.mockResolvedValue(new Response(JSON.stringify(ctx), { status: 200 }))
    expect(await fetchPoolMapContext('http://api', 1)).toEqual(ctx)
    expect(apiFetch).toHaveBeenCalledWith('/api/pools/1/map-context', {}, { baseUrl: 'http://api' })
  })

  it('devuelve null si no ok', async () => {
    apiFetch.mockResolvedValue(new Response('err', { status: 500 }))
    expect(await fetchPoolMapContext('http://api', 1)).toBeNull()
  })
})
