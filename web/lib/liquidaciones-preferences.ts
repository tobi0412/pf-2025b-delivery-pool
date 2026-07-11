const STORAGE_KEY = "liquidaciones:prefs:v1"

type StoredPrefs = {
  poolId?: number | null
  mainSection?: "weekly" | "daily"
  weeklyByPool?: Record<string, number>
  dailyCycleByPool?: Record<string, number>
  dailyCalendarCollapsed?: boolean
}

function read(): StoredPrefs {
  if (typeof window === "undefined") return {}
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as StoredPrefs
  } catch {
    return {}
  }
}

function write(patch: Partial<StoredPrefs>) {
  if (typeof window === "undefined") return
  const next = { ...read(), ...patch }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
}

export function getStoredPoolId(): number | null {
  const id = read().poolId
  return typeof id === "number" ? id : null
}

export function setStoredPoolId(poolId: number) {
  write({ poolId })
}

export function getStoredMainSection(): "weekly" | "daily" {
  return read().mainSection === "daily" ? "daily" : "weekly"
}

export function setStoredMainSection(section: "weekly" | "daily") {
  write({ mainSection: section })
}

export function getStoredWeeklyLiquidationId(poolId: number): number | null {
  const id = read().weeklyByPool?.[String(poolId)]
  return typeof id === "number" ? id : null
}

export function setStoredWeeklyLiquidationId(poolId: number, liquidationId: number) {
  const weeklyByPool = { ...read().weeklyByPool, [String(poolId)]: liquidationId }
  write({ weeklyByPool })
}

export function getStoredDailyCycleId(poolId: number): number | null {
  const id = read().dailyCycleByPool?.[String(poolId)]
  return typeof id === "number" ? id : null
}

export function setStoredDailyCycleId(poolId: number, cycleId: number) {
  const dailyCycleByPool = { ...read().dailyCycleByPool, [String(poolId)]: cycleId }
  write({ dailyCycleByPool })
}

export function getDailyCalendarCollapsed(): boolean {
  // Por defecto minimizado; solo queda abierto si el usuario lo expandió (false).
  return read().dailyCalendarCollapsed !== false
}

export function setDailyCalendarCollapsed(collapsed: boolean) {
  write({ dailyCalendarCollapsed: collapsed })
}
