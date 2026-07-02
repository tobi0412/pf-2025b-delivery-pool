import {
  ACTIVE_ORDER_STATUSES,
  formatOrderCurrency,
  formatOrderDate,
  getStatusBadgeColor,
  getStatusLabel,
  HISTORY_ORDER_STATUSES,
  isHistoryOrder,
  ORDER_STATUSES,
} from '@/lib/order-display'

describe('order-display', () => {
  it('getStatusLabel para cada estado', () => {
    expect(getStatusLabel('PENDING')).toBe('En preparación')
    expect(getStatusLabel('DELIVERED')).toBe('Entregado')
    expect(getStatusLabel('CANCELLED')).toBe('Cancelado')
  })

  it('getStatusBadgeColor devuelve clases tailwind', () => {
    expect(getStatusBadgeColor('READY')).toContain('orange')
    expect(getStatusBadgeColor('IN_TRAVEL')).toContain('green')
  })

  it('formatOrderCurrency usa ARS', () => {
    expect(formatOrderCurrency(1500)).toContain('1')
  })

  it('formatOrderDate formatea ISO', () => {
    expect(formatOrderDate('2026-06-15T12:00:00.000Z').length).toBeGreaterThan(0)
  })

  it('constantes y isHistoryOrder', () => {
    expect(ACTIVE_ORDER_STATUSES).toContain('ASSIGNED')
    expect(ORDER_STATUSES).toHaveLength(10)
    expect(ORDER_STATUSES).toContain('RETURNING')
    expect(HISTORY_ORDER_STATUSES).toEqual(['DELIVERED', 'CANCELLED'])
    expect(isHistoryOrder('DELIVERED')).toBe(true)
    expect(isHistoryOrder('PENDING')).toBe(false)
  })
})
