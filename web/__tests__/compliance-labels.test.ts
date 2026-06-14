import { complianceEventLabel, complianceEventSeverity } from '@/lib/compliance-labels'

describe('complianceEventLabel', () => {
  it('traduce SHIFT_NO_SHOW', () => {
    expect(complianceEventLabel('SHIFT_NO_SHOW')).toBe('No se presentó al turno')
  })

  it('devuelve fallback legible para códigos desconocidos', () => {
    expect(complianceEventLabel('CUSTOM_CODE')).toBe('custom code')
  })
})

describe('complianceEventSeverity', () => {
  it('marca eventos de efectivo como destructive', () => {
    expect(complianceEventSeverity('CASH_SETTLEMENT_REJECTED')).toBe('destructive')
  })

  it('marca abandono y no-show como warning', () => {
    expect(complianceEventSeverity('ORDER_ABANDONED')).toBe('warning')
    expect(complianceEventSeverity('SHIFT_NO_SHOW')).toBe('warning')
  })

  it('usa muted para otros códigos', () => {
    expect(complianceEventSeverity('SHIFT_LATE_CANCEL')).toBe('muted')
  })
})
