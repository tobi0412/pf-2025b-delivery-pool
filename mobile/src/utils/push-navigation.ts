export type PushNavigationIntent =
  | { type: 'ORDER_ASSIGNED'; orderId: number }
  | { type: 'ORDER_DESTINATION_UPDATED'; orderId: number }
  | { type: 'CASH_SETTLEMENT'; paymentId?: number }
  | { type: 'SHIFT'; bookingId?: number }
  | null;

export function parsePushNavigationIntent(data: unknown): PushNavigationIntent {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const record = data as Record<string, unknown>;
  const type = record.type;
  if (type === 'ORDER_ASSIGNED') {
    const orderId = Number(record.order_id);
    if (Number.isFinite(orderId) && orderId > 0) {
      return { type: 'ORDER_ASSIGNED', orderId };
    }
    return null;
  }
  if (type === 'ORDER_DESTINATION_UPDATED') {
    const orderId = Number(record.order_id);
    if (Number.isFinite(orderId) && orderId > 0) {
      return { type: 'ORDER_DESTINATION_UPDATED', orderId };
    }
    return null;
  }
  if (type === 'CASH_SETTLEMENT_CONFIRMED' || type === 'CASH_SETTLEMENT_REJECTED') {
    const paymentIdRaw = record.payment_id;
    const paymentId =
      paymentIdRaw == null ? undefined : Number(paymentIdRaw);
    return {
      type: 'CASH_SETTLEMENT',
      paymentId:
        paymentId != null && Number.isFinite(paymentId) ? paymentId : undefined,
    };
  }
  if (type === 'SHIFT_CHECK_IN_REMINDER' || type === 'SHIFT_NO_SHOW') {
    const bookingIdRaw = record.booking_id;
    const bookingId =
      bookingIdRaw == null ? undefined : Number(bookingIdRaw);
    return {
      type: 'SHIFT',
      bookingId: bookingId != null && Number.isFinite(bookingId) ? bookingId : undefined,
    };
  }
  return null;
}
