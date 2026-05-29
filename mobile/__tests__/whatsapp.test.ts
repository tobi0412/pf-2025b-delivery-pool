import {
  buildWhatsAppUrl,
  normalizePhoneForWhatsApp,
  riderBusinessWhatsAppMessage,
} from '../src/utils/whatsapp';

describe('whatsapp utils', () => {
  it('normaliza celular argentino 10 dígitos', () => {
    expect(normalizePhoneForWhatsApp('11 2345-6789')).toBe('5491123456789');
  });

  it('normaliza prefijo 549 ya presente', () => {
    expect(normalizePhoneForWhatsApp('+54 9 11 2345-6789')).toBe('5491123456789');
  });

  it('buildWhatsAppUrl incluye mensaje codificado', () => {
    const url = buildWhatsAppUrl('11 2345-6789', 'Hola');
    expect(url).toContain('https://wa.me/5491123456789');
    expect(url).toContain('text=Hola');
  });

  it('riderBusinessWhatsAppMessage menciona pedido', () => {
    expect(riderBusinessWhatsAppMessage('Pizza Norte', [42])).toContain('Pizza Norte');
    expect(riderBusinessWhatsAppMessage('Pizza Norte', [42])).toContain('#42');
  });
});
