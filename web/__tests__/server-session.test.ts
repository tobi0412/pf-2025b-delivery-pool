import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthSession } from '@/lib/supabase/browser-auth-types'
import { REFRESH_TOKEN_COOKIE, sessionFromAuthResponse } from '@/lib/supabase/auth-session-utils'
import {
  buildClearRefreshTokenCookie,
  buildRefreshTokenCookie,
} from '@/lib/supabase/server-session'

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}))

import { cookies } from 'next/headers'
import {
  clearServerSession,
  getServerSession,
  persistServerSession,
  readRefreshTokenFromCookies,
} from '@/lib/supabase/server-session'

describe('server-session cookies', () => {
  const cookieStore = {
    get: vi.fn(),
    set: vi.fn(),
  }

  beforeEach(() => {
    cookieStore.get.mockReset()
    cookieStore.set.mockReset()
    vi.mocked(cookies).mockResolvedValue(cookieStore as never)
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://abc.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon'
  })

  it('persistServerSession escribe cookie HttpOnly', async () => {
    const session: AuthSession = {
      access_token: 'access',
      refresh_token: 'refresh-token',
    }

    await persistServerSession(session)

    expect(cookieStore.set).toHaveBeenCalledWith(buildRefreshTokenCookie('refresh-token'))
  })

  it('clearServerSession borra cookie', async () => {
    await clearServerSession()
    expect(cookieStore.set).toHaveBeenCalledWith(buildClearRefreshTokenCookie())
  })

  it('readRefreshTokenFromCookies lee dp-refresh-token', async () => {
    cookieStore.get.mockReturnValue({ name: REFRESH_TOKEN_COOKIE, value: 'abc' })
    await expect(readRefreshTokenFromCookies()).resolves.toBe('abc')
  })

  it('getServerSession devuelve null sin cookie', async () => {
    cookieStore.get.mockReturnValue(undefined)
    await expect(getServerSession()).resolves.toBeNull()
  })

  it('getServerSession no rompe si fetch falla', async () => {
    cookieStore.get.mockReturnValue({ name: REFRESH_TOKEN_COOKIE, value: 'rt' })
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
    vi.stubGlobal('fetch', fetchMock)

    await expect(getServerSession()).resolves.toBeNull()
    expect(fetchMock).toHaveBeenCalled()

    vi.unstubAllGlobals()
  })

  it('sessionFromAuthResponse normaliza tokens', () => {
    const session = sessionFromAuthResponse({
      access_token: 'a',
      refresh_token: 'r',
      expires_in: 3600,
    })
    expect(session).toMatchObject({ access_token: 'a', refresh_token: 'r' })
  })
})
