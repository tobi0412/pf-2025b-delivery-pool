import { vi } from 'vitest'
import {
  fetchPoolMetrics,
  fetchPoolMetricsPart,
  formatDelta,
  formatMinutes,
  formatMoney,
  formatPct,
  formatPeriodRange,
  WEEKDAY_LABELS,
} from '@/lib/metrics-api'

describe('metrics-api formatters', () => {
  it('formatPct', () => {
    expect(formatPct(0.75)).toBe('75%')
    expect(formatPct(null)).toBe('—')
  })

  it('formatMinutes', () => {
    expect(formatMinutes(12)).toBe('12 min')
    expect(formatMinutes(undefined)).toBe('—')
  })

  it('formatMoney', () => {
    expect(formatMoney(1000)).toContain('1')
    expect(formatMoney(null)).toBe('—')
  })

  it('formatDelta', () => {
    expect(formatDelta(110, 100)).toBe('+10% vs período anterior')
    expect(formatDelta(100, 0)).toBeNull()
    expect(formatDelta(null, 100)).toBeNull()
  })

  it('formatPeriodRange y WEEKDAY_LABELS', () => {
    expect(formatPeriodRange('2026-06-01', '2026-06-15').length).toBeGreaterThan(0)
    expect(WEEKDAY_LABELS).toHaveLength(7)
  })
})

describe('fetchPoolMetrics', () => {
  const authFetch = vi.fn()

  beforeEach(() => {
    authFetch.mockReset()
  })

  it('fetch con liquidation_id', async () => {
    authFetch.mockResolvedValue(
      new Response(JSON.stringify({ period: { type: 'liquidation' } }), { status: 200 }),
    )
    const data = await fetchPoolMetrics(authFetch, 1, 2, 'liquidation', 99)
    expect(data.period.type).toBe('liquidation')
    expect(authFetch.mock.calls[0][0]).toContain('liquidation_id=99')
  })

  it('fetch part summary incluye query param', async () => {
    authFetch.mockResolvedValue(
      new Response(JSON.stringify({ period: { type: '7d' }, business: { delivered_count: 1 }, pool: null }), {
        status: 200,
      }),
    )
    await fetchPoolMetricsPart(authFetch, 1, 2, '7d', 'summary')
    expect(authFetch.mock.calls[0][0]).toContain('part=summary')
  })

  it('lanza en error', async () => {
    authFetch.mockResolvedValue(new Response('', { status: 500 }))
    await expect(fetchPoolMetrics(authFetch, 1, 2, '7d')).rejects.toThrow()
  })
})
