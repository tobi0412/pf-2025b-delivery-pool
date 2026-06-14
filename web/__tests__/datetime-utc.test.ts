import { formatUtcIsoForDisplay, localDatetimeInputToUtcIso } from '@/lib/datetime-utc'

describe('localDatetimeInputToUtcIso', () => {
  it('convierte datetime-local a ISO UTC', () => {
    const iso = localDatetimeInputToUtcIso('2026-06-15T14:30')
    expect(iso).toBeTruthy()
    expect(new Date(iso!).toISOString()).toBe(iso)
  })

  it('acepta valor con segundos', () => {
    expect(localDatetimeInputToUtcIso('2026-06-15T14:30:00')).toBeTruthy()
  })

  it('devuelve null para vacío o inválido', () => {
    expect(localDatetimeInputToUtcIso('')).toBeNull()
    expect(localDatetimeInputToUtcIso('invalid')).toBeNull()
  })
})

describe('formatUtcIsoForDisplay', () => {
  it('formatea ISO válido', () => {
    const formatted = formatUtcIsoForDisplay('2026-06-15T14:30:00.000Z')
    expect(formatted.length).toBeGreaterThan(0)
  })

  it('devuelve vacío para null', () => {
    expect(formatUtcIsoForDisplay(null)).toBe('')
  })

  it('devuelve original si no parsea', () => {
    expect(formatUtcIsoForDisplay('not-a-date')).toBe('not-a-date')
  })
})
