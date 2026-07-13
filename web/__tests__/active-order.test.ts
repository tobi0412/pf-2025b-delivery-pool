import {
  isActiveOrderStatus,
  isAddressCorrectionWindowOpen,
  sortActiveOrders,
  type ActiveOrder,
} from '@/lib/active-order'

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

  it('isAddressCorrectionWindowOpen exige estado y deadline vigente', () => {
    const now = new Date('2026-06-01T10:00:00Z').getTime()
    expect(
      isAddressCorrectionWindowOpen(
        order({
          id: 4,
          status: 'AWAITING_ADDRESS_FIX',
          creation_date: '2026-06-01T09:00:00Z',
          address_correction_deadline_at: '2026-06-01T10:01:00Z',
        }),
        now,
      ),
    ).toBe(true)
    expect(
      isAddressCorrectionWindowOpen(
        order({
          id: 5,
          status: 'AWAITING_ADDRESS_FIX',
          creation_date: '2026-06-01T09:00:00Z',
          address_correction_deadline_at: '2026-06-01T09:59:00Z',
        }),
        now,
      ),
    ).toBe(false)
    expect(
      isAddressCorrectionWindowOpen(
        order({
          id: 6,
          status: 'IN_TRAVEL',
          creation_date: '2026-06-01T09:00:00Z',
          address_correction_deadline_at: '2026-06-01T10:01:00Z',
        }),
        now,
      ),
    ).toBe(false)
  })
})
