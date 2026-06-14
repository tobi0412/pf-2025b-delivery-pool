import {
  buildWhatsAppUrl,
  formatPhoneDisplay,
  normalizePhoneForWhatsApp,
} from '@/lib/whatsapp'

describe('whatsapp utils', () => {
  it('normaliza celular argentino 10 dígitos', () => {
    expect(normalizePhoneForWhatsApp('11 2345-6789')).toBe('5491123456789')
  })

  it('normaliza prefijo 549 ya presente', () => {
    expect(normalizePhoneForWhatsApp('+54 9 11 2345-6789')).toBe('5491123456789')
  })

  it('devuelve null para teléfonos inválidos', () => {
    expect(normalizePhoneForWhatsApp('123')).toBeNull()
    expect(normalizePhoneForWhatsApp(null)).toBeNull()
  })

  it('buildWhatsAppUrl incluye mensaje codificado', () => {
    const url = buildWhatsAppUrl('11 2345-6789', 'Hola')
    expect(url).toContain('https://wa.me/5491123456789')
    expect(url).toContain('text=Hola')
  })

  it('buildWhatsAppUrl sin mensaje devuelve solo base', () => {
    expect(buildWhatsAppUrl('11 2345-6789')).toBe('https://wa.me/5491123456789')
  })

  it('formatPhoneDisplay trim espacios', () => {
    expect(formatPhoneDisplay('  11 2345  ')).toBe('11 2345')
    expect(formatPhoneDisplay('')).toBeNull()
  })
})
