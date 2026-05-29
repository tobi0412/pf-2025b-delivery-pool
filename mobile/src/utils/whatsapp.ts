/** Normaliza teléfonos argentinos para enlaces wa.me. */
export function normalizePhoneForWhatsApp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, '');
  if (digits.length < 8) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('549') && digits.length >= 12) return digits;
  if (digits.startsWith('54') && digits.length >= 11) return digits;
  if (digits.startsWith('15') && digits.length === 10) return `549${digits.slice(2)}`;
  if (digits.startsWith('0')) return normalizePhoneForWhatsApp(digits.slice(1));
  if (digits.length === 10) return `549${digits}`;
  return digits.length >= 10 ? digits : null;
}

export function buildWhatsAppUrl(
  phone: string | null | undefined,
  message?: string,
): string | null {
  const normalized = normalizePhoneForWhatsApp(phone);
  if (!normalized) return null;
  const base = `https://wa.me/${normalized}`;
  if (!message?.trim()) return base;
  return `${base}?text=${encodeURIComponent(message.trim())}`;
}

export function riderBusinessWhatsAppMessage(businessName: string, orderIds: number[]): string {
  const orders =
    orderIds.length === 1
      ? `pedido #${orderIds[0]}`
      : `pedidos ${orderIds.map((id) => `#${id}`).join(', ')}`;
  return `Hola ${businessName}, soy el repartidor del pool. Te escribo por el ${orders}.`;
}
