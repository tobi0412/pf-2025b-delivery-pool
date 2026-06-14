import { vi } from 'vitest'
import { resolveMapPositionWithOptionalGeocode } from '@/lib/resolve-map-position'

vi.mock('@/lib/geoapify-geocode-cache', () => ({
  geocodeAddressWithLocalCache: vi.fn(),
}))

import { geocodeAddressWithLocalCache } from '@/lib/geoapify-geocode-cache'

describe('resolveMapPositionWithOptionalGeocode', () => {
  const geocodeMock = vi.mocked(geocodeAddressWithLocalCache)

  beforeEach(() => {
    geocodeMock.mockReset()
  })

  it('usa coordenadas almacenadas', async () => {
    const result = await resolveMapPositionWithOptionalGeocode({
      address: 'Calle 1',
      latitude: -34.6,
      longitude: -58.4,
      apiKey: 'key',
    })
    expect(result).toEqual({ coords: [-34.6, -58.4], source: 'stored' })
    expect(geocodeMock).not.toHaveBeenCalled()
  })

  it('geocodifica si faltan coords', async () => {
    geocodeMock.mockResolvedValue([-34.5, -58.3])
    const result = await resolveMapPositionWithOptionalGeocode({
      address: 'Calle 1',
      apiKey: 'key',
    })
    expect(result).toEqual({ coords: [-34.5, -58.3], source: 'geocode' })
  })

  it('devuelve null sin address o apiKey', async () => {
    expect(
      await resolveMapPositionWithOptionalGeocode({ address: '', apiKey: 'key' }),
    ).toBeNull()
    expect(
      await resolveMapPositionWithOptionalGeocode({ address: 'Calle', apiKey: '' }),
    ).toBeNull()
  })
})
