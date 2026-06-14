import { latLonFromGeoapifyPlace } from '@/lib/geoapify-place'

describe('latLonFromGeoapifyPlace', () => {
  it('extrae lat lon de feature GeoJSON', () => {
    expect(
      latLonFromGeoapifyPlace({
        geometry: { coordinates: [-58.4, -34.6] },
      }),
    ).toEqual({ lat: -34.6, lon: -58.4 })
  })

  it('devuelve null para datos inválidos', () => {
    expect(latLonFromGeoapifyPlace(null)).toBeNull()
    expect(latLonFromGeoapifyPlace({ geometry: { coordinates: [] } })).toBeNull()
    expect(latLonFromGeoapifyPlace({ geometry: { coordinates: ['x', 'y'] } })).toBeNull()
  })
})
