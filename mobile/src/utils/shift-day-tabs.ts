export type ShiftDayTab = {
  key: string;
  label: string;
  sublabel?: string;
};

export function buildDayTabsFromDates(dates: string[]): ShiftDayTab[] {
  const unique = [...new Set(dates)].sort();
  return unique.map((iso) => {
    const d = new Date(iso + 'T12:00:00');
    return {
      key: iso,
      label: d.toLocaleDateString('es-AR', { weekday: 'short' }),
      sublabel: d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }),
    };
  });
}

const WEEKDAYS = [
  ['MONDAY', 'Lun'],
  ['TUESDAY', 'Mar'],
  ['WEDNESDAY', 'Mié'],
  ['THURSDAY', 'Jue'],
  ['FRIDAY', 'Vie'],
  ['SATURDAY', 'Sáb'],
  ['SUNDAY', 'Dom'],
] as const;

export function buildDayTabsFromWeekdays(days: (string | null | undefined)[]): ShiftDayTab[] {
  const present = new Set<string>();
  for (const day of days) {
    if (day) present.add(day);
  }
  const tabs: ShiftDayTab[] = [];
  for (const [key, label] of WEEKDAYS) {
    if (present.has(key)) tabs.push({ key, label });
  }
  return tabs;
}
