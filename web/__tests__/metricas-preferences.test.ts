import {
  getStoredMetricsPeriod,
  setStoredMetricsPeriod,
} from '@/lib/metricas-preferences'

describe('metricas-preferences', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('default 7d', () => {
    expect(getStoredMetricsPeriod()).toBe('7d')
  })

  it('persiste y lee periodo', () => {
    setStoredMetricsPeriod('30d')
    expect(getStoredMetricsPeriod()).toBe('30d')
    setStoredMetricsPeriod('liquidation')
    expect(getStoredMetricsPeriod()).toBe('liquidation')
  })

  it('ignora valores inválidos', () => {
    localStorage.setItem('metricas:prefs:v1', JSON.stringify({ period: 'bad' }))
    expect(getStoredMetricsPeriod()).toBe('7d')
  })
})
