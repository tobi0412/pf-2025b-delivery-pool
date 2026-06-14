import { vi } from 'vitest'
import {
  persistBackendCoordsAfterGeocode,
  persistResolvedMapPositionIfNeeded,
} from '@/lib/persist-geocoded-coords'

const apiFetch = vi.fn()

vi.mock('@/lib/api-client', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}))

describe('persist-geocoded-coords', () => {
  beforeEach(() => {
    apiFetch.mockReset()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('persistResolvedMapPositionIfNeeded solo geocode', async () => {
    apiFetch.mockResolvedValue(new Response('', { status: 200 }))
    await persistResolvedMapPositionIfNeeded('http://api', 'business', 1, {
      coords: [-34.6, -58.4],
      source: 'geocode',
    })
    expect(apiFetch).toHaveBeenCalledWith(
      '/api/businesses/1/coordinates',
      expect.objectContaining({ method: 'PATCH' }),
      { baseUrl: 'http://api' },
    )

    apiFetch.mockClear()
    await persistResolvedMapPositionIfNeeded('http://api', 'order', 2, {
      coords: [-34.6, -58.4],
      source: 'stored',
    })
    expect(apiFetch).not.toHaveBeenCalled()
  })

  it('persistBackendCoordsAfterGeocode order path', async () => {
    apiFetch.mockResolvedValue(new Response('', { status: 200 }))
    const ok = await persistBackendCoordsAfterGeocode('http://api', 'order', 5, -34.6, -58.4)
    expect(ok).toBe(true)
    expect(apiFetch).toHaveBeenCalledWith(
      '/api/orders/5/destination-coordinates',
      expect.any(Object),
      { baseUrl: 'http://api' },
    )
  })

  it('devuelve false en error', async () => {
    apiFetch.mockRejectedValue(new Error('network'))
    expect(await persistBackendCoordsAfterGeocode('http://api', 'business', 1, 1, 2)).toBe(false)
  })

  it('devuelve false si response no ok', async () => {
    apiFetch.mockResolvedValue(new Response('', { status: 400 }))
    expect(await persistBackendCoordsAfterGeocode('http://api', 'business', 1, 1, 2)).toBe(false)
  })
})
