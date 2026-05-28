const SHIFT_EVENT_LABELS: Record<string, string> = {
  BOOKED: "Reservado",
  CANCELLED: "Cancelado",
  LATE_CANCEL: "Cancelación tardía",
  CHECK_IN: "Check-in",
  CHECK_OUT: "Check-out",
  NO_SHOW: "Ausente",
  COMPLETED: "Completado",
}

export function shiftEventLabel(eventType: string): string {
  return SHIFT_EVENT_LABELS[eventType] ?? eventType.replaceAll("_", " ").toLowerCase()
}

export const JS_DAY_TO_ENUM = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
] as const

export function serviceDateMatchesDayFilter(serviceDate: string, dayFilter: string | null): boolean {
  if (!dayFilter || dayFilter === "ALL") return true
  const d = new Date(`${serviceDate}T12:00:00`)
  return JS_DAY_TO_ENUM[d.getDay()] === dayFilter
}

export function localDateMatchesDayFilter(localDate: string, dayFilter: string | null): boolean {
  if (!dayFilter || dayFilter === "ALL") return true
  const d = new Date(`${localDate}T12:00:00`)
  return JS_DAY_TO_ENUM[d.getDay()] === dayFilter
}
