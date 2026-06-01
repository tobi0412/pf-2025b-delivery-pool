import { shiftApi, ShiftReservation } from '../services/shift.service';
import { isActiveShiftReservation } from './shift-format';
import { formatAppError } from './errors';

export type CheckOutShiftResult =
  | { ok: true; bookings: ShiftReservation[] }
  | { ok: false; reason: 'already_closed'; message: string; bookings: ShiftReservation[] }
  | { ok: false; reason: 'blocked'; message: string }
  | { ok: false; reason: 'error'; message: string };

export function checkoutBlockedByActiveOrders(message: string): boolean {
  return /pedido|check-in|finalizar el turno|conflicto/i.test(message);
}

export async function checkoutShiftReservation(
  reservationId: number
): Promise<CheckOutShiftResult> {
  const fresh = await shiftApi.myReservations({ force: true });
  const current = fresh.find((b) => b.id === reservationId);
  if (!current || !isActiveShiftReservation(current)) {
    return {
      ok: false,
      reason: 'already_closed',
      message: 'Este turno ya no está activo. Actualizamos la lista.',
      bookings: fresh,
    };
  }

  try {
    await shiftApi.checkOut(reservationId);
    shiftApi.invalidateReservationsCache();
    const bookings = await shiftApi.myReservations({ force: true });
    return { ok: true, bookings };
  } catch (e) {
    const message = formatAppError(e);
    if (/check-in antes de finalizar/i.test(message)) {
      shiftApi.invalidateReservationsCache();
      const bookings = await shiftApi.myReservations({ force: true });
      return {
        ok: false,
        reason: 'already_closed',
        message: 'Este turno ya no está activo. Actualizamos la lista.',
        bookings,
      };
    }
    if (checkoutBlockedByActiveOrders(message)) {
      return { ok: false, reason: 'blocked', message };
    }
    return { ok: false, reason: 'error', message };
  }
}
