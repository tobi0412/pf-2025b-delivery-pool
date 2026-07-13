import {
  adminDailyInboundSubtitle,
  adminInboundSubtitle,
  cycleDayKey,
  cycleDayLabel,
  isPaymentActionRequired,
  isPaymentAwaitingReview,
  isPaymentSettled,
  payerSubtitle,
  paymentStatusLabel,
  paymentStatusVariant,
} from '@/lib/payment-flow'

describe('payment-flow', () => {
  it('traduce estados conocidos', () => {
    expect(paymentStatusLabel('PENDING')).toBe('Pendiente')
    expect(paymentStatusLabel('UNKNOWN')).toBe('UNKNOWN')
  })

  it('paymentStatusVariant según estado', () => {
    expect(paymentStatusVariant('REJECTED')).toBe('destructive')
    expect(paymentStatusVariant('PENDING')).toBe('outline')
    expect(paymentStatusVariant('PAID')).toBe('default')
    expect(paymentStatusVariant('OPEN')).toBe('neutral')
  })

  it('flags de acción y revisión', () => {
    expect(isPaymentActionRequired('PENDING')).toBe(true)
    expect(isPaymentActionRequired('PAID')).toBe(false)
    expect(isPaymentAwaitingReview('PROOF_SUBMITTED')).toBe(true)
    expect(isPaymentSettled('APPROVED')).toBe(true)
  })

  it('cycleDayKey usa fecha local', () => {
    expect(cycleDayKey('2026-06-15T00:00:00.000Z')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('cycleDayLabel formatea la fecha del ciclo', () => {
    const label = cycleDayLabel('2026-06-15T12:00:00.000Z', 'PENDING')
    expect(label).toMatch(/jun/i)
    expect(label).not.toContain('Pendiente')
  })

  it('subtítulos según rol y estado', () => {
    expect(payerSubtitle('REJECTED')).toContain('Revisá')
    expect(adminInboundSubtitle('PROOF_SUBMITTED')).toContain('confirmá')
    expect(adminDailyInboundSubtitle('PAID')).toBe('Transferencia recibida')
  })
})
