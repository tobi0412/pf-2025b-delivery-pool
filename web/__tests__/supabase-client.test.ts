import { vi } from 'vitest'

vi.unmock('@/lib/supabase/client')

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(),
}))

import { createClient } from '@supabase/supabase-js'
import {
  getSupabaseBrowserClient,
  getSupabaseSession,
  refreshSupabaseSession,
} from '@/lib/supabase/client'

const createClientMock = vi.mocked(createClient)

describe('supabase client', () => {
  const env = process.env

  beforeEach(async () => {
    process.env = { ...env }
    createClientMock.mockReset()
    vi.resetModules()
    vi.unmock('@/lib/supabase/client')
  })

  afterAll(() => {
    process.env = env
  })

  it('getSupabaseBrowserClient null sin env', async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    const mod = await import('@/lib/supabase/client')
    expect(mod.getSupabaseBrowserClient()).toBeNull()
  })

  it('getSupabaseSession devuelve sesión', async () => {
    const session = { access_token: 't' }
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
        signOut: vi.fn().mockResolvedValue({}),
      },
    }
    expect(await getSupabaseSession(client as never)).toEqual(session)
  })

  it('getSupabaseSession limpia refresh inválido', async () => {
    const signOut = vi.fn().mockResolvedValue({})
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: null },
          error: new Error('Invalid refresh token'),
        }),
        signOut,
      },
    }
    expect(await getSupabaseSession(client as never)).toBeNull()
    expect(signOut).toHaveBeenCalled()
  })

  it('refreshSupabaseSession devuelve sesión refrescada', async () => {
    const session = { access_token: 'new' }
    const client = {
      auth: {
        refreshSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
        signOut: vi.fn(),
      },
    }
    expect(await refreshSupabaseSession(client as never)).toEqual(session)
  })

  it('getSupabaseBrowserClient crea cliente singleton', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://sb.test'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon'
    const fakeClient = { auth: {} }
    createClientMock.mockReturnValue(fakeClient as never)
    const mod = await import('@/lib/supabase/client')
    const a = mod.getSupabaseBrowserClient()
    const b = mod.getSupabaseBrowserClient()
    expect(a).toBe(fakeClient)
    expect(b).toBe(a)
    expect(createClientMock).toHaveBeenCalledTimes(1)
  })
})
