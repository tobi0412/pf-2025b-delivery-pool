export type ShiftSlotRow = {
  id: number
  pool_id: number
  day_of_week: string | null
  local_date: string | null
  start_time: string
  end_time: string
  label: string | null
  max_motorcycles: number
  active: boolean
}

export const DAY_OPTIONS = [
  { value: "MONDAY", label: "Lunes" },
  { value: "TUESDAY", label: "Martes" },
  { value: "WEDNESDAY", label: "Miércoles" },
  { value: "THURSDAY", label: "Jueves" },
  { value: "FRIDAY", label: "Viernes" },
  { value: "SATURDAY", label: "Sábado" },
  { value: "SUNDAY", label: "Domingo" },
] as const

export const WEEKDAY_VALUES = DAY_OPTIONS.map((d) => d.value)
export const WEEKDAYS_MON_FRI = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as const
export const WEEKEND_VALUES = ["SATURDAY", "SUNDAY"] as const

export type SlotFormState = {
  days: string[]
  start: string
  end: string
  label: string
  max: string
}

export type WeeklySlotGroup = {
  start_time: string
  end_time: string
  label: string | null
  max_motorcycles: number
  slots: ShiftSlotRow[]
}

export function dayLabel(day: string | null): string {
  if (!day) return "—"
  return DAY_OPTIONS.find((d) => d.value === day)?.label ?? day
}

export function formatDaysSummary(days: string[]): string {
  const sorted = [...days].sort(
    (a, b) =>
      WEEKDAY_VALUES.indexOf(a as (typeof WEEKDAY_VALUES)[number]) -
      WEEKDAY_VALUES.indexOf(b as (typeof WEEKDAY_VALUES)[number]),
  )
  if (sorted.length === 7) return "Todos los días"
  if (sorted.length === 5 && WEEKDAYS_MON_FRI.every((d) => sorted.includes(d))) {
    return "Lun–Vie"
  }
  if (sorted.length === 2 && WEEKEND_VALUES.every((d) => sorted.includes(d))) {
    return "Sáb–Dom"
  }
  return sorted.map((d) => dayLabel(d).slice(0, 3)).join(", ")
}

export function formatTime(t: string): string {
  return t?.length >= 5 ? t.slice(0, 5) : t
}

export function isShiftSlotActive(slot: ShiftSlotRow): boolean {
  return slot.active === true
}

export function groupWeeklyShiftSlots(slots: ShiftSlotRow[]): WeeklySlotGroup[] {
  const map = new Map<string, WeeklySlotGroup>()
  for (const slot of slots) {
    if (slot.local_date || !slot.day_of_week) continue
    const key = `${slot.start_time}|${slot.end_time}|${slot.label ?? ""}|${slot.max_motorcycles}|${isShiftSlotActive(slot)}`
    const existing = map.get(key)
    if (existing) {
      existing.slots.push(slot)
    } else {
      map.set(key, {
        start_time: slot.start_time,
        end_time: slot.end_time,
        label: slot.label,
        max_motorcycles: slot.max_motorcycles,
        slots: [slot],
      })
    }
  }
  return [...map.values()]
    .map((group) => ({
      ...group,
      slots: group.slots.sort(
        (a, b) =>
          WEEKDAY_VALUES.indexOf(a.day_of_week! as (typeof WEEKDAY_VALUES)[number]) -
          WEEKDAY_VALUES.indexOf(b.day_of_week! as (typeof WEEKDAY_VALUES)[number]),
      ),
    }))
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
}

export function defaultSlotForm(): SlotFormState {
  return {
    days: [...WEEKDAYS_MON_FRI],
    start: "12:00",
    end: "14:00",
    label: "",
    max: "2",
  }
}

export async function parseApiError(res: Response, fallback: string): Promise<string> {
  const text = await res.text()
  if (!text) return fallback
  try {
    const body = JSON.parse(text) as { message?: string }
    return body.message ?? text
  } catch {
    return text
  }
}
