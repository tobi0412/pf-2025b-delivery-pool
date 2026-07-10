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
  const fetchMock = vi.fn()

  beforeEach(() => {
    process.env = { ...env }
    resetBrowserAuthClientForTests()
    vi.restoreAllMocks()
    vi.unmock('@/lib/supabase/client')
    window.sessionStorage.clear()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterAll(() => {
    process.env = env
    vi.unstubAllGlobals()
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
    const session = {
      access_token: token,
      refresh_token: 'refresh',
      user: { id: 'user-1', email: 'a@test.com' },
    }

    fetchMock.mockImplementation((input: RequestInfo, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.url
      if (url.endsWith('/api/auth/session') && init?.method === 'POST') {
        return Promise.resolve(new Response(JSON.stringify({ session }), { status: 200 }))
      }
      if (url.endsWith('/api/auth/session') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(new Response(JSON.stringify({ session }), { status: 200 }))
      }
      if (url.includes('/auth/v1/user')) {
        return Promise.resolve(
          new Response(JSON.stringify({ user: session.user }), { status: 200 }),
        )
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    })

    const client = getSupabaseBrowserClient()
    expect(client).not.toBeNull()
    await client!.auth.setSession({ access_token: token, refresh_token: 'refresh' })
    expect(await getSupabaseSession(client!)).toMatchObject({ access_token: token })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/session',
      expect.objectContaining({ method: 'POST' }),
    )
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
