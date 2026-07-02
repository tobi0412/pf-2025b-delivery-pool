import { vi } from 'vitest'

vi.unmock('@/lib/supabase/client')

import {
  getSupabaseBrowserClient,
  getSupabaseSession,
  refreshSupabaseSession,
  resetBrowserAuthClientForTests,
} from '@/lib/supabase/client'

describe('supabase browser auth client', () => {
  const env = process.env

  beforeEach(() => {
    process.env = { ...env }
    resetBrowserAuthClientForTests()
    vi.restoreAllMocks()
    vi.unmock('@/lib/supabase/client')
    window.localStorage.clear()
  })

  afterAll(() => {
    process.env = env
  })

  it('getSupabaseBrowserClient null sin env', () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    expect(getSupabaseBrowserClient()).toBeNull()
  })

  it('getSupabaseSession devuelve sesión almacenada', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://abc.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon'
    const payload = btoa(JSON.stringify({ sub: 'user-1', email: 'a@test.com', exp: 9999999999 }))
    const token = `header.${payload}.sig`
    window.localStorage.setItem(
      'sb-abc-auth-token',
      JSON.stringify({ access_token: token, refresh_token: 'refresh', user: { id: 'user-1', email: 'a@test.com' } }),
    )
    const client = getSupabaseBrowserClient()
    expect(client).not.toBeNull()
    expect(await getSupabaseSession(client!)).toMatchObject({ access_token: token })
  })

  it('getSupabaseSession limpia refresh inválido', async () => {
    const signOut = vi.fn().mockResolvedValue({ data: {}, error: null })
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: null },
          error: { message: 'Invalid refresh token' },
        }),
        signOut,
      },
    }
    expect(await getSupabaseSession(client as never)).toBeNull()
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('refreshSupabaseSession devuelve sesión refrescada', async () => {
    const session = { access_token: 'new', refresh_token: 'r2' }
    const client = {
      auth: {
        refreshSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
        signOut: vi.fn(),
      },
    }
    expect(await refreshSupabaseSession(client as never)).toEqual(session)
  })

  it('getSupabaseBrowserClient crea cliente singleton', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://sb.test.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon'
    const a = getSupabaseBrowserClient()
    const b = getSupabaseBrowserClient()
    expect(a).toBe(b)
    expect(a?.auth.signInWithPassword).toBeTypeOf('function')
  })
})
