import { renderHook } from '@testing-library/react'
import { vi } from 'vitest'
import { useDeliveryRealtime } from '@/hooks/use-delivery-realtime'

describe('useDeliveryRealtime', () => {
  it('dispara refetch inicial sin Supabase Realtime', () => {
    const onDataChange = vi.fn()
    renderHook(() => useDeliveryRealtime(onDataChange))
    expect(onDataChange).toHaveBeenCalledTimes(1)
  })
})
