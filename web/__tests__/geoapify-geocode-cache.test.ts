import { vi } from 'vitest'
import {
  geocodeAddressWithLocalCache,
  lookupGeocodeTuple,
  normalizeGeocodeQuery,
  storeGeocodeTuple,
} from '@/lib/geoapify-geocode-cache'

describe('geoapify-geocode-cache', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
  })

  it('normalizeGeocodeQuery normaliza espacios', () => {
    expect(normalizeGeocodeQuery('  Calle   Falsa  ')).toBe('calle falsa')
  })

  it('store y lookup en caché', () => {
    const key = normalizeGeocodeQuery('Calle 1')
    storeGeocodeTuple(key, -34.6, -58.4)
    expect(lookupGeocodeTuple(key)).toEqual([-34.6, -58.4])
  })

  it('geocodeAddressWithLocalCache usa caché', async () => {
    const key = normalizeGeocodeQuery('Cached')
    storeGeocodeTuple(key, 1, 2)
    const result = await geocodeAddressWithLocalCache('Cached', 'api-key')
    expect(result).toEqual([1, 2])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('geocodeAddressWithLocalCache fetch y guarda', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          features: [{ geometry: { coordinates: [-58.4, -34.6] } }],
        }),
        { status: 200 },
      ),
    )
    const result = await geocodeAddressWithLocalCache('Nueva Calle', 'api-key')
    expect(result).toEqual([-34.6, -58.4])
    expect(lookupGeocodeTuple(normalizeGeocodeQuery('Nueva Calle'))).toEqual([-34.6, -58.4])
  })

  it('devuelve null sin apiKey o address', async () => {
    expect(await geocodeAddressWithLocalCache('', 'key')).toBeNull()
    expect(await geocodeAddressWithLocalCache('addr', '')).toBeNull()
  })
})
