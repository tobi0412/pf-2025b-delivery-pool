import type { ShiftReservation } from '../services/shift.service';
import { formatShiftTime, isActiveShiftReservation, isWithinCheckInWindow, todayLocalIso } from './shift-format';
import { formatBookingSlot } from './shift-summary';

export type ShiftTurnoAction = 'check_in' | 'check_out' | 'none';

export type ShiftTurnoCardModel = {
  booking: ShiftReservation | null;
  action: ShiftTurnoAction;
  title: string;
  subtitle: string;
  slotLabel: string;
  inWindow: boolean;
  windowHint?: string;
};

export function resolveShiftTurnoCard(bookings: ShiftReservation[]): ShiftTurnoCardModel {
  const active = bookings.find(isActiveShiftReservation);
  if (active) {
    return {
      booking: active,
      action: 'check_out',
      title: 'Turno en curso',
      subtitle: 'Finalizá el turno cuando termines tu franja.',
      slotLabel: formatBookingSlot(active),
      inWindow: true,
    };
  }

  const today = todayLocalIso();
  const todayBooking = bookings.find((b) => b.service_date === today && !isActiveShiftReservation(b));
  if (todayBooking) {
    const inWindow = isWithinCheckInWindow(
      todayBooking.service_date,
      todayBooking.start_time,
      todayBooking.end_time
    );

    return {
      booking: todayBooking,
      action: inWindow ? 'check_in' : 'none',
      title: inWindow ? 'Tu turno de hoy' : 'Turno reservado hoy',
      subtitle: inWindow
        ? 'Iniciá check-in para recibir pedidos del pool.'
        : `Podés iniciar desde ${formatShiftTime(todayBooking.start_time)} (hasta 15 min antes).`,
      slotLabel: formatBookingSlot(todayBooking),
      inWindow,
      windowHint: inWindow
        ? undefined
        : `Disponible ${formatShiftTime(todayBooking.start_time)} – ${formatShiftTime(todayBooking.end_time)}`,
    };
  }

  let upcoming: ShiftReservation | undefined;
  for (const b of bookings) {
    if (b.service_date >= today && !isActiveShiftReservation(b)) {
      if (!upcoming || b.service_date.localeCompare(upcoming.service_date) < 0) {
        upcoming = b;
      }
    }
  }

  if (upcoming) {
    return {
      booking: upcoming,
      action: 'none',
      title: 'Próximo turno',
      subtitle: 'Cuando llegue el día, vas a poder iniciar check-in acá.',
      slotLabel: formatBookingSlot(upcoming),
      inWindow: false,
    };
  }

  return {
    booking: null,
    action: 'none',
    title: 'Sin turnos próximos',
    subtitle: 'Reservá franjas para operar con el pool.',
    slotLabel: '',
    inWindow: false,
  };
}
