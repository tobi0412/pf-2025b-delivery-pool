import { renderHook } from '@testing-library/react'
import { vi } from 'vitest'
import { useSafeBack } from '@/lib/use-safe-back'

const push = vi.fn()
const back = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, back, replace: vi.fn(), prefetch: vi.fn() }),
}))

describe('useSafeBack', () => {
  beforeEach(() => {
    push.mockReset()
    back.mockReset()
  })

  it('usa router.back si hay historial', () => {
    Object.defineProperty(window, 'history', {
      value: { length: 3 },
      configurable: true,
    })
    const { result } = renderHook(() => useSafeBack('/home'))
    result.current()
    expect(back).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('usa fallback si no hay historial', () => {
    Object.defineProperty(window, 'history', {
      value: { length: 1 },
      configurable: true,
    })
    const { result } = renderHook(() => useSafeBack('/fallback'))
    result.current()
    expect(push).toHaveBeenCalledWith('/fallback')
  })
})
