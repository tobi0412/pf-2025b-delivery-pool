import { describe, expect, it, vi } from 'vitest'
import { resolveAuthRedirect } from '@/lib/auth-redirects'

vi.mock('next/navigation', () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`)
  }),
}))

vi.mock('@/lib/supabase/server-session', () => ({
  getServerSession: vi.fn(),
}))

describe('resolveAuthRedirect', () => {
  it('login redirige a home con sesión de comercio', () => {
    expect(
      resolveAuthRedirect(
        {
          access_token: 'a',
          refresh_token: 'r',
          user: { id: '1', user_metadata: { app_role: 'business' } },
        },
        'login',
      ),
    ).toBe('/')
  })

  it('home redirige a login sin sesión', () => {
    expect(resolveAuthRedirect(null, 'home')).toBe('/login')
  })

  it('commerce redirige repartidor a home', () => {
    expect(
      resolveAuthRedirect(
        {
          access_token: 'a',
          refresh_token: 'r',
          user: { id: '1', user_metadata: { app_role: 'rider' } },
        },
        'commerce',
      ),
    ).toBe('/')
  })
})
