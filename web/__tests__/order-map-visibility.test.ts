import { isOrderVisibleOnMap } from '@/lib/order-map-visibility'

describe('isOrderVisibleOnMap', () => {
  it('incluye listos, asignados y en camino', () => {
    expect(isOrderVisibleOnMap('READY')).toBe(true)
    expect(isOrderVisibleOnMap('ASSIGNED')).toBe(true)
    expect(isOrderVisibleOnMap('IN_TRAVEL')).toBe(true)
    expect(isOrderVisibleOnMap('PENDING')).toBe(false)
    expect(isOrderVisibleOnMap('DELIVERED')).toBe(false)
  })
})
