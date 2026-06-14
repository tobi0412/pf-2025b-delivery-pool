import { isActiveOrderStatus, sortActiveOrders, type ActiveOrder } from '@/lib/active-order'

function order(
  partial: Partial<ActiveOrder> & Pick<ActiveOrder, 'id' | 'status' | 'creation_date'>,
): ActiveOrder {
  return {
    description: 'Pedido',
    destination_address: 'Calle 1',
    business: { id: 1, name: 'Biz', address: 'Calle 1' },
    rider: null,
    amount: 100,
    notes: null,
    ...partial,
  }
}

describe('active-order', () => {
  it('isActiveOrderStatus reconoce estados activos', () => {
    expect(isActiveOrderStatus('IN_TRAVEL')).toBe(true)
    expect(isActiveOrderStatus('DELIVERED')).toBe(false)
  })

  it('sortActiveOrders ordena por prioridad de estado y fecha', () => {
    const sorted = sortActiveOrders([
      order({ id: 1, status: 'PENDING', creation_date: '2026-06-01T10:00:00Z' }),
      order({ id: 2, status: 'IN_TRAVEL', creation_date: '2026-06-01T09:00:00Z' }),
      order({ id: 3, status: 'PENDING', creation_date: '2026-06-02T10:00:00Z' }),
    ])
    expect(sorted.map((o) => o.id)).toEqual([3, 1, 2])
  })
})
