import {
  getDailyCalendarCollapsed,
  getStoredDailyCycleId,
  getStoredMainSection,
  getStoredPoolId,
  getStoredWeeklyLiquidationId,
  setDailyCalendarCollapsed,
  setStoredDailyCycleId,
  setStoredMainSection,
  setStoredPoolId,
  setStoredWeeklyLiquidationId,
} from '@/lib/liquidaciones-preferences'

describe('liquidaciones-preferences', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('pool id roundtrip', () => {
    setStoredPoolId(42)
    expect(getStoredPoolId()).toBe(42)
  })

  it('main section default weekly', () => {
    expect(getStoredMainSection()).toBe('weekly')
    setStoredMainSection('daily')
    expect(getStoredMainSection()).toBe('daily')
  })

  it('weekly y daily ids por pool', () => {
    setStoredWeeklyLiquidationId(1, 100)
    setStoredDailyCycleId(1, 200)
    expect(getStoredWeeklyLiquidationId(1)).toBe(100)
    expect(getStoredDailyCycleId(1)).toBe(200)
    expect(getStoredWeeklyLiquidationId(2)).toBeNull()
  })

  it('calendar collapsed', () => {
    expect(getDailyCalendarCollapsed()).toBe(true)
    setDailyCalendarCollapsed(false)
    expect(getDailyCalendarCollapsed()).toBe(false)
    setDailyCalendarCollapsed(true)
    expect(getDailyCalendarCollapsed()).toBe(true)
  })
})
