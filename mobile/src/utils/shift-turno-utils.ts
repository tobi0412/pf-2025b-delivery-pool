import type { ShiftReservation } from '../services/shift.service';
import { formatShiftTime } from './shift-format';
import { formatBookingSlot } from './shift-summary';

const CHECKIN_GRACE_MINUTES = 30;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function dateTime(serviceDate: string, time: string): Date {
  const [h, m, s] = time.split(':').map((x) => parseInt(x, 10));
  const d = new Date(serviceDate + 'T12:00:00');
  d.setHours(h || 0, m || 0, s || 0, 0);
  return d;
}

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
  const active = bookings.find((b) => b.checked_in && !b.checked_out_at);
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

  const today = todayIso();
  const todayBooking = bookings.find((b) => b.service_date === today && !b.checked_in);
  if (todayBooking) {
    const start = dateTime(todayBooking.service_date, todayBooking.start_time);
    const end = dateTime(todayBooking.service_date, todayBooking.end_time);
    const now = new Date();
    const windowStart = new Date(start.getTime() - CHECKIN_GRACE_MINUTES * 60_000);
    const inWindow = now >= windowStart && now <= end;

    return {
      booking: todayBooking,
      action: inWindow ? 'check_in' : 'none',
      title: inWindow ? 'Tu turno de hoy' : 'Turno reservado hoy',
      subtitle: inWindow
        ? 'Iniciá check-in para recibir pedidos del pool.'
        : `Podés iniciar desde ${formatShiftTime(todayBooking.start_time)} (hasta ${CHECKIN_GRACE_MINUTES} min antes).`,
      slotLabel: formatBookingSlot(todayBooking),
      inWindow,
      windowHint: inWindow
        ? undefined
        : `Disponible ${formatShiftTime(todayBooking.start_time)} – ${formatShiftTime(todayBooking.end_time)}`,
    };
  }

  const upcoming = bookings
    .filter((b) => b.service_date >= today && !b.checked_in)
    .sort((a, b) => a.service_date.localeCompare(b.service_date))[0];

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
