import { isOrderVisibleOnMap } from '@/lib/order-map-visibility'

describe('isOrderVisibleOnMap', () => {
  it('solo READY y ASSIGNED son visibles', () => {
    expect(isOrderVisibleOnMap('READY')).toBe(true)
    expect(isOrderVisibleOnMap('ASSIGNED')).toBe(true)
    expect(isOrderVisibleOnMap('PENDING')).toBe(false)
    expect(isOrderVisibleOnMap('DELIVERED')).toBe(false)
  })
})
