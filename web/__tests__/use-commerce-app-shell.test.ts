import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useCommerceAppShell } from '@/lib/use-commerce-app-shell'

const push = vi.fn()
const replace = vi.fn()
const apiFetch = vi.fn()
const getSupabaseBrowserClient = vi.fn()
const getSupabaseSession = vi.fn()
const signOut = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace, back: vi.fn(), prefetch: vi.fn() }),
}))

vi.mock('@/lib/api-client', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}))

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => getSupabaseBrowserClient(),
  getSupabaseSession: (...args: unknown[]) => getSupabaseSession(...args),
}))

describe('useCommerceAppShell', () => {
  beforeEach(() => {
    push.mockReset()
    replace.mockReset()
    apiFetch.mockReset()
    getSupabaseBrowserClient.mockReset()
    getSupabaseSession.mockReset()
    signOut.mockReset()
  })

  it('no redirige desde el hook sin sesión', async () => {
    getSupabaseBrowserClient.mockReturnValue({ auth: { signOut } })
    getSupabaseSession.mockResolvedValue(null)

    renderHook(() => useCommerceAppShell())

    await waitFor(() => expect(replace).not.toHaveBeenCalled())
  })

  it('carga comercios para cuenta business', async () => {
    getSupabaseBrowserClient.mockReturnValue({ auth: { signOut } })
    getSupabaseSession.mockResolvedValue({
      user: { email: 'biz@test.com', user_metadata: { app_role: 'business' } },
    })
    apiFetch.mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify([{ id: 10, name: 'Cafe' }]), { status: 200 }),
      ),
    )

    const { result } = renderHook(() => useCommerceAppShell())

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.role).toBe('business')
    expect(result.current.businesses).toEqual([{ id: 10, name: 'Cafe' }])
    expect(result.current.selectedBusinessId).toBe(10)
  })

  it('admin no lista comercios', async () => {
    getSupabaseBrowserClient.mockReturnValue({ auth: { signOut } })
    getSupabaseSession.mockResolvedValue({
      user: { email: 'admin@test.com', user_metadata: { app_role: 'admin' } },
    })

    const { result } = renderHook(() => useCommerceAppShell())

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.role).toBe('admin')
    expect(result.current.businesses).toEqual([])
    expect(apiFetch).not.toHaveBeenCalled()
  })
})
