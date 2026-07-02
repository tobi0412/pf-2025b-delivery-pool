const POOL_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Argentina/Buenos_Aires',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const POOL_TIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Argentina/Buenos_Aires',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function isActiveShiftReservation(booking: {
  checked_in?: boolean;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
}): boolean {
  return Boolean(booking.checked_in_at ?? booking.checked_in) && !booking.checked_out_at;
}

export function formatShiftTime(t: string): string {
  return t?.length >= 5 ? t.slice(0, 5) : t;
}

export function formatLocalDate(d: Date): string {
  const parts = POOL_DATE_FORMATTER.formatToParts(d);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${byType.year}-${byType.month}-${byType.day}`;
}

/** Fecha calendario local (no UTC) para comparar con service_date del API. */
export function todayLocalIso(): string {
  return formatLocalDate(new Date());
}

const CHECK_IN_WINDOW_MINUTES = 15;

function slotDateTime(serviceDate: string, time: string): Date {
  return new Date(`${serviceDate}T${time.length === 5 ? `${time}:00` : time}-03:00`);
}

function slotEndDateTime(serviceDate: string, startTime: string, endTime: string): Date {
  const end = slotDateTime(serviceDate, endTime);
  const start = slotDateTime(serviceDate, startTime);
  if (end <= start) end.setDate(end.getDate() + 1);
  return end;
}

function earliestCheckInDateTime(serviceDate: string, startTime: string): Date {
  return new Date(
    slotDateTime(serviceDate, startTime).getTime() - CHECK_IN_WINDOW_MINUTES * 60_000
  );
}

function formatPoolLocalTime(date: Date): string {
  const parts = POOL_TIME_FORMATTER.formatToParts(date);
  const hour = parts.find((part) => part.type === 'hour')?.value ?? '00';
  const minute = parts.find((part) => part.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

/** Alineado con app.shifts.check-in-window-minutes-before-start del backend. */
export function isWithinCheckInWindow(
  serviceDate: string,
  startTime: string,
  endTime: string,
  now = new Date()
): boolean {
  const end = slotEndDateTime(serviceDate, startTime, endTime);
  const earliest = earliestCheckInDateTime(serviceDate, startTime);
  return now >= earliest && now < end;
}

export type ShiftCheckInAvailability = {
  canCheckIn: boolean;
  statusHint: string | null;
};

/** Estado de check-in manual alineado con las reglas del backend. */
export function getShiftCheckInAvailability(
  booking: {
    service_date: string;
    start_time: string;
    end_time: string;
    checked_in?: boolean;
    checked_in_at?: string | null;
    checked_out_at?: string | null;
  },
  now = new Date()
): ShiftCheckInAvailability {
  if (isActiveShiftReservation(booking)) {
    return { canCheckIn: false, statusHint: null };
  }

  if (
    isWithinCheckInWindow(booking.service_date, booking.start_time, booking.end_time, now)
  ) {
    return { canCheckIn: true, statusHint: null };
  }

  const today = todayLocalIso();
  const earliestLabel = formatPoolLocalTime(
    earliestCheckInDateTime(booking.service_date, booking.start_time)
  );

  if (booking.service_date > today) {
    const dateLabel = new Date(booking.service_date + 'T12:00:00').toLocaleDateString('es-AR', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    });
    return {
      canCheckIn: false,
      statusHint: `Check-in disponible el ${dateLabel} desde las ${earliestLabel}.`,
    };
  }

  const slotEnd = slotEndDateTime(booking.service_date, booking.start_time, booking.end_time);
  if (now >= slotEnd) {
    return {
      canCheckIn: false,
      statusHint: 'El turno de hoy ya finalizó. Podés iniciar de nuevo en la próxima ocurrencia.',
    };
  }

  return {
    canCheckIn: false,
    statusHint: `Check-in disponible desde las ${earliestLabel} (15 min antes del inicio).`,
  };
}

export function shiftSlotKey(s: { slot_id: number }): string {
  return String(s.slot_id);
}

export function uniqueBookingRequests(
  requests: { slot_id: number }[]
): { slot_id: number }[] {
  const seen = new Set<string>();
  const unique: { slot_id: number }[] = [];
  for (const req of requests) {
    const key = String(req.slot_id);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ slot_id: req.slot_id });
  }
  return unique;
}

const DAY_LABELS: Record<string, string> = {
  MONDAY: 'Lunes',
  TUESDAY: 'Martes',
  WEDNESDAY: 'Miércoles',
  THURSDAY: 'Jueves',
  FRIDAY: 'Viernes',
  SATURDAY: 'Sábado',
  SUNDAY: 'Domingo',
};

export function formatShiftWeekday(dayOfWeek: string | null | undefined, serviceDate?: string): string {
  if (dayOfWeek && DAY_LABELS[dayOfWeek]) return DAY_LABELS[dayOfWeek];
  if (!serviceDate) return 'Turno puntual';
  return new Date(serviceDate + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'long' });
}

export function defaultAvailabilityRange(): { from: string; to: string } {
  const from = new Date();
  const to = new Date();
  to.setDate(to.getDate() + 14);
  return {
    from: formatLocalDate(from),
    to: formatLocalDate(to),
  };
}
