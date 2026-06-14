import { renderHook } from '@testing-library/react'
import { vi } from 'vitest'
import { useDeliveryRealtime } from '@/hooks/use-delivery-realtime'

const removeChannel = vi.fn()
const subscribe = vi.fn().mockReturnValue({})
const on = vi.fn().mockReturnThis()
const channel = vi.fn(() => ({ on, subscribe }))
const getSupabaseBrowserClient = vi.fn()

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => getSupabaseBrowserClient(),
}))

describe('useDeliveryRealtime', () => {
  beforeEach(() => {
    getSupabaseBrowserClient.mockReset()
    channel.mockClear()
    on.mockClear()
    subscribe.mockClear()
    removeChannel.mockReset()
  })

  it('no suscribe sin cliente supabase', () => {
    getSupabaseBrowserClient.mockReturnValue(null)
    renderHook(() => useDeliveryRealtime(vi.fn()))
    expect(channel).not.toHaveBeenCalled()
  })

  it('suscribe canal y limpia al desmontar', () => {
    getSupabaseBrowserClient.mockReturnValue({
      channel,
      removeChannel,
    })
    const onDataChange = vi.fn()
    const { unmount } = renderHook(() => useDeliveryRealtime(onDataChange))

    expect(channel).toHaveBeenCalledWith('deliverypool-public')
    expect(on).toHaveBeenCalled()
    expect(subscribe).toHaveBeenCalled()

    unmount()
    expect(removeChannel).toHaveBeenCalled()
  })
})
