import { latLonTupleFromStored } from '@/lib/lat-lon'

describe('latLonTupleFromStored', () => {
  it('devuelve tupla válida', () => {
    expect(latLonTupleFromStored(-34.6, -58.4)).toEqual([-34.6, -58.4])
  })

  it('rechaza valores inválidos', () => {
    expect(latLonTupleFromStored(null, 1)).toBeNull()
    expect(latLonTupleFromStored(91, 0)).toBeNull()
    expect(latLonTupleFromStored(0, 200)).toBeNull()
    expect(latLonTupleFromStored(NaN, 0)).toBeNull()
  })
})
