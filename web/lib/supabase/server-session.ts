import { cookies } from "next/headers"
import type { AuthSession, AuthUser } from "@/lib/supabase/browser-auth-types"
import {
  REFRESH_TOKEN_COOKIE,
  isSessionExpired,
  sessionFromAuthResponse,
  supabaseAuthConfigFromEnv,
  userFromAccessToken,
} from "@/lib/supabase/auth-session-utils"

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  }
}

export function buildRefreshTokenCookie(refreshToken: string) {
  return {
    name: REFRESH_TOKEN_COOKIE,
    value: refreshToken,
    ...cookieOptions(),
  }
}

export function buildClearRefreshTokenCookie() {
  return {
    name: REFRESH_TOKEN_COOKIE,
    value: "",
    ...cookieOptions(),
    maxAge: 0,
  }
}

async function fetchUser(config: { authUrl: string; anonKey: string }, accessToken: string): Promise<AuthUser | null> {
  try {
    const response = await fetch(`${config.authUrl}/user`, {
      method: "GET",
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${accessToken}`,
        "X-Supabase-Api-Version": "2024-01-01",
      },
    })
    if (!response.ok) return userFromAccessToken(accessToken) ?? null
    const data = (await response.json().catch(() => ({}))) as { user?: AuthUser }
    return data.user ?? userFromAccessToken(accessToken) ?? null
  } catch {
    return userFromAccessToken(accessToken) ?? null
  }
}

async function refreshSessionFromToken(refreshToken: string): Promise<AuthSession | null> {
  const config = supabaseAuthConfigFromEnv()
  if (!config) return null

  try {
    const response = await fetch(`${config.authUrl}/token?grant_type=refresh_token`, {
      method: "POST",
      headers: {
        apikey: config.anonKey,
        "Content-Type": "application/json",
        "X-Supabase-Api-Version": "2024-01-01",
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })

    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
    if (!response.ok) return null
    return sessionFromAuthResponse(data)
  } catch {
    // Red caída / DNS / Supabase inalcanzable: no tumbar el RSC.
    return null
  }
}

export async function readRefreshTokenFromCookies(): Promise<string | null> {
  const cookieStore = await cookies()
  return cookieStore.get(REFRESH_TOKEN_COOKIE)?.value ?? null
}

export async function getServerSession(): Promise<AuthSession | null> {
  try {
    const refreshToken = await readRefreshTokenFromCookies()
    if (!refreshToken) return null

    const session = await refreshSessionFromToken(refreshToken)
    if (!session) return null

    if (!session.user) {
      const config = supabaseAuthConfigFromEnv()
      if (config) {
        session.user = (await fetchUser(config, session.access_token)) ?? undefined
      }
    }

    return session
  } catch {
    return null
  }
}

export async function persistServerSession(session: AuthSession): Promise<AuthSession> {
  const cookieStore = await cookies()
  cookieStore.set(buildRefreshTokenCookie(session.refresh_token))
  return session
}

export async function clearServerSession(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(buildClearRefreshTokenCookie())
}

export async function hydrateSessionFromRefreshToken(refreshToken: string): Promise<AuthSession | null> {
  let session = await refreshSessionFromToken(refreshToken)
  if (!session) return null

  if (isSessionExpired(session)) {
    session = await refreshSessionFromToken(session.refresh_token)
    if (!session) return null
  }

  const config = supabaseAuthConfigFromEnv()
  if (config && !session.user) {
    session.user = (await fetchUser(config, session.access_token)) ?? undefined
  }

  return session
}
