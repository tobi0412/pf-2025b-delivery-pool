import {
  JS_DAY_TO_ENUM,
  localDateMatchesDayFilter,
  serviceDateMatchesDayFilter,
  shiftEventLabel,
} from '@/lib/shift-event-labels'

describe('shift-event-labels', () => {
  it('shiftEventLabel traduce eventos', () => {
    expect(shiftEventLabel('CHECK_IN')).toBe('Check-in')
    expect(shiftEventLabel('CUSTOM_EVENT')).toBe('custom event')
  })

  it('serviceDateMatchesDayFilter filtra por día', () => {
    expect(serviceDateMatchesDayFilter('2026-06-15', null)).toBe(true)
    expect(serviceDateMatchesDayFilter('2026-06-15', 'ALL')).toBe(true)
    const monday = '2026-06-15'
    const day = JS_DAY_TO_ENUM[new Date(`${monday}T12:00:00`).getDay()]
    expect(serviceDateMatchesDayFilter(monday, day)).toBe(true)
    expect(serviceDateMatchesDayFilter(monday, 'SUNDAY')).toBe(
      day === 'SUNDAY',
    )
  })

  it('localDateMatchesDayFilter filtra por día', () => {
    expect(localDateMatchesDayFilter('2026-06-15', null)).toBe(true)
  })
})
