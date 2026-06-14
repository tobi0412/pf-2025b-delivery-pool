import { vi } from 'vitest'
import { fetchPublicPoolGeo } from '@/lib/public-pool-geo'

describe('fetchPublicPoolGeo', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
  })

  it('parsea círculo geo válido', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          center_latitude: -34.6,
          center_longitude: -58.4,
          operation_radius_meters: 5000,
        }),
        { status: 200 },
      ),
    )
    const geo = await fetchPublicPoolGeo('http://api.test', 1)
    expect(geo).toEqual({ lat: -34.6, lon: -58.4, radiusMeters: 5000 })
  })

  it('devuelve null si response no ok', async () => {
    fetchMock.mockResolvedValue(new Response('err', { status: 404 }))
    expect(await fetchPublicPoolGeo('http://api.test/', 1)).toBeNull()
  })

  it('devuelve null si datos incompletos', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }))
    expect(await fetchPublicPoolGeo('http://api.test', 1)).toBeNull()
  })

  it('devuelve null si fetch falla', async () => {
    fetchMock.mockRejectedValue(new Error('network'))
    expect(await fetchPublicPoolGeo('http://api.test', 1)).toBeNull()
  })
})
