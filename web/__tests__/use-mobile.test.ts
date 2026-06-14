import { renderHook } from '@testing-library/react'
import { vi } from 'vitest'
import { useIsMobile } from '@/hooks/use-mobile'

describe('useIsMobile', () => {
  const matchMediaMock = vi.fn()

  beforeEach(() => {
    matchMediaMock.mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: matchMediaMock,
    })
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 500,
    })
  })

  it('detecta viewport móvil', () => {
    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(true)
  })

  it('detecta viewport desktop', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true })
    matchMediaMock.mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(false)
  })
})
