import { parsePushNavigationIntent } from '../src/utils/push-navigation';

describe('parsePushNavigationIntent', () => {
  it('parsea ORDER_ASSIGNED con order_id', () => {
    expect(
      parsePushNavigationIntent({ type: 'ORDER_ASSIGNED', order_id: 42 })
    ).toEqual({ type: 'ORDER_ASSIGNED', orderId: 42 });
  });

  it('parsea ORDER_DESTINATION_UPDATED con order_id', () => {
    expect(
      parsePushNavigationIntent({ type: 'ORDER_DESTINATION_UPDATED', order_id: 12 })
    ).toEqual({ type: 'ORDER_DESTINATION_UPDATED', orderId: 12 });
  });

  it('parsea CASH_SETTLEMENT_CONFIRMED', () => {
    expect(
      parsePushNavigationIntent({ type: 'CASH_SETTLEMENT_CONFIRMED', payment_id: 9 })
    ).toEqual({ type: 'CASH_SETTLEMENT', paymentId: 9 });
  });

  it('ignora ORDER_ASSIGNED sin order_id válido', () => {
    expect(parsePushNavigationIntent({ type: 'ORDER_ASSIGNED' })).toBeNull();
  });

  it('parsea recordatorio de turno', () => {
    expect(
      parsePushNavigationIntent({ type: 'SHIFT_CHECK_IN_REMINDER', booking_id: 7 })
    ).toEqual({ type: 'SHIFT', bookingId: 7 });
  });

  it('parsea no-show sin booking_id', () => {
    expect(parsePushNavigationIntent({ type: 'SHIFT_NO_SHOW' })).toEqual({
      type: 'SHIFT',
      bookingId: undefined,
    });
  });

  it('retorna null para payload desconocido', () => {
    expect(parsePushNavigationIntent(null)).toBeNull();
    expect(parsePushNavigationIntent({ type: 'OTHER' })).toBeNull();
  });
});
