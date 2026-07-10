import type { AuthSession, AuthUser } from "@/lib/supabase/browser-auth-types"

export const REFRESH_TOKEN_COOKIE = "dp-refresh-token"

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split(".")
  if (parts.length < 2) return null
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/")
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=")
    return JSON.parse(atob(padded)) as Record<string, unknown>
  } catch {
    return null
  }
}

export function expiresAtFromToken(accessToken: string, expiresIn?: number): number | undefined {
  const payload = decodeJwtPayload(accessToken)
  if (typeof payload?.exp === "number") return payload.exp
  if (typeof expiresIn === "number") return Math.floor(Date.now() / 1000) + expiresIn
  return undefined
}

export function userFromAccessToken(accessToken: string): AuthUser | undefined {
  const payload = decodeJwtPayload(accessToken)
  if (!payload || typeof payload.sub !== "string") return undefined
  return {
    id: payload.sub,
    email: typeof payload.email === "string" ? payload.email : undefined,
    user_metadata:
      payload.user_metadata && typeof payload.user_metadata === "object"
        ? (payload.user_metadata as AuthUser["user_metadata"])
        : undefined,
    app_metadata:
      payload.app_metadata && typeof payload.app_metadata === "object"
        ? (payload.app_metadata as AuthUser["app_metadata"])
        : undefined,
  }
}

export function sessionFromAuthResponse(data: Record<string, unknown>): AuthSession | null {
  const access_token = typeof data.access_token === "string" ? data.access_token : null
  const refresh_token = typeof data.refresh_token === "string" ? data.refresh_token : null
  if (!access_token || !refresh_token) return null

  const user =
    data.user && typeof data.user === "object"
      ? (data.user as AuthUser)
      : userFromAccessToken(access_token)

  return {
    access_token,
    refresh_token,
    expires_in: typeof data.expires_in === "number" ? data.expires_in : undefined,
    expires_at:
      typeof data.expires_at === "number"
        ? data.expires_at
        : expiresAtFromToken(access_token, typeof data.expires_in === "number" ? data.expires_in : undefined),
    token_type: typeof data.token_type === "string" ? data.token_type : undefined,
    user,
  }
}

export function isSessionExpired(session: AuthSession): boolean {
  if (session.expires_at == null) return false
  return session.expires_at <= Math.floor(Date.now() / 1000)
}

export function supabaseAuthConfigFromEnv():
  | { url: string; anonKey: string; authUrl: string; projectRef: string }
  | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey) return null

  const base = new URL(url.endsWith("/") ? url : `${url}/`)
  return {
    url: base.origin,
    anonKey,
    authUrl: `${base.origin}/auth/v1`,
    projectRef: base.hostname.split(".")[0],
  }
}
