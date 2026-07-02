import type {
  AuthChangeEvent,
  AuthError,
  AuthResult,
  AuthSession,
  AuthStateChangeCallback,
  AuthSubscription,
  AuthUser,
} from "@/lib/supabase/browser-auth-types"

type AuthConfig = {
  url: string
  anonKey: string
  authUrl: string
  storageKey: string
}

type StoredSession = Omit<AuthSession, "user"> & { user?: AuthUser }

const listeners = new Set<AuthStateChangeCallback>()
let cachedClient: BrowserAuthClient | null = null

function authConfigFromEnv(): AuthConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey) return null

  const base = new URL(url.endsWith("/") ? url : `${url}/`)
  const projectRef = base.hostname.split(".")[0]
  return {
    url: base.origin,
    anonKey,
    authUrl: `${base.origin}/auth/v1`,
    storageKey: `sb-${projectRef}-auth-token`,
  }
}

function toAuthError(error: unknown, status?: number): AuthError {
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>
    const message =
      (typeof record.msg === "string" && record.msg) ||
      (typeof record.message === "string" && record.message) ||
      (typeof record.error_description === "string" && record.error_description) ||
      (typeof record.error === "string" && record.error) ||
      "Error de autenticación"
    return { message, status }
  }
  if (error instanceof Error) return { message: error.message, status }
  return { message: "Error de autenticación", status }
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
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

function expiresAtFromToken(accessToken: string, expiresIn?: number): number | undefined {
  const payload = decodeJwtPayload(accessToken)
  if (typeof payload?.exp === "number") return payload.exp
  if (typeof expiresIn === "number") return Math.floor(Date.now() / 1000) + expiresIn
  return undefined
}

function userFromAccessToken(accessToken: string): AuthUser | undefined {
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

function readStoredSession(config: AuthConfig): AuthSession | null {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(config.storageKey)
  if (!raw) return null
  try {
    const stored = JSON.parse(raw) as StoredSession
    if (!stored.access_token || !stored.refresh_token) return null
    const user = stored.user ?? userFromAccessToken(stored.access_token)
    return { ...stored, user }
  } catch {
    return null
  }
}

function writeStoredSession(config: AuthConfig, session: StoredSession | null) {
  if (typeof window === "undefined") return
  if (!session) {
    window.localStorage.removeItem(config.storageKey)
    window.localStorage.removeItem(`${config.storageKey}-code-verifier`)
    return
  }
  window.localStorage.setItem(config.storageKey, JSON.stringify(session))
}

function notifyAuthListeners(event: AuthChangeEvent, session: AuthSession | null) {
  for (const listener of listeners) {
    listener(event, session)
  }
}

async function authRequest<T>(
  config: AuthConfig,
  path: string,
  init: RequestInit & { accessToken?: string } = {},
): Promise<AuthResult<T>> {
  const headers = new Headers(init.headers)
  headers.set("apikey", config.anonKey)
  headers.set("X-Supabase-Api-Version", "2024-01-01")
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json")
  }
  if (!headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${init.accessToken ?? config.anonKey}`)
  }

  try {
    const response = await fetch(`${config.authUrl}${path}`, {
      ...init,
      headers,
    })
    const data = (await response.json().catch(() => ({}))) as T & Record<string, unknown>
    if (!response.ok) {
      return { data: data as T, error: toAuthError(data, response.status) }
    }
    return { data: data as T, error: null }
  } catch (error) {
    return { data: {} as T, error: toAuthError(error) }
  }
}

function sessionFromAuthResponse(data: Record<string, unknown>): AuthSession | null {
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

async function fetchUser(config: AuthConfig, accessToken: string): Promise<AuthUser | null> {
  const { data, error } = await authRequest<{ user?: AuthUser }>(config, "/user", {
    method: "GET",
    accessToken,
  })
  if (error || !data.user) return userFromAccessToken(accessToken) ?? null
  return data.user
}

async function persistSession(
  config: AuthConfig,
  session: AuthSession,
  event: AuthChangeEvent = "SIGNED_IN",
): Promise<AuthSession> {
  const stored: StoredSession = {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    token_type: session.token_type,
    user: session.user,
  }
  writeStoredSession(config, stored)
  notifyAuthListeners(event, session)
  return session
}

function createBrowserAuthApi(config: AuthConfig) {
  return {
    async getSession(): Promise<AuthResult<{ session: AuthSession | null }>> {
      const session = readStoredSession(config)
      return { data: { session }, error: null }
    },

    async refreshSession(): Promise<AuthResult<{ session: AuthSession | null }>> {
      const current = readStoredSession(config)
      if (!current?.refresh_token) {
        return { data: { session: null }, error: null }
      }
      const { data, error } = await authRequest<Record<string, unknown>>(config, "/token?grant_type=refresh_token", {
        method: "POST",
        body: JSON.stringify({ refresh_token: current.refresh_token }),
      })
      if (error) {
        if (error.status === 401 || /invalid refresh token|refresh token not found/i.test(error.message)) {
          writeStoredSession(config, null)
          notifyAuthListeners("SIGNED_OUT", null)
        }
        return { data: { session: null }, error }
      }
      const session = sessionFromAuthResponse(data)
      if (!session) return { data: { session: null }, error: { message: "Respuesta de sesión inválida" } }
      const persisted = await persistSession(config, session, "TOKEN_REFRESHED")
      return { data: { session: persisted }, error: null }
    },

    async signInWithPassword(credentials: {
      email: string
      password: string
    }): Promise<AuthResult<{ session: AuthSession | null; user: AuthUser | null }>> {
      const { data, error } = await authRequest<Record<string, unknown>>(config, "/token?grant_type=password", {
        method: "POST",
        body: JSON.stringify({ email: credentials.email, password: credentials.password }),
      })
      if (error) return { data: { session: null, user: null }, error }
      const session = sessionFromAuthResponse(data)
      if (!session) return { data: { session: null, user: null }, error: { message: "Respuesta de sesión inválida" } }
      const persisted = await persistSession(config, session, "SIGNED_IN")
      return { data: { session: persisted, user: persisted.user ?? null }, error: null }
    },

    async signOut(options: { scope?: "global" | "local" | "others" } = {}): Promise<AuthResult<Record<string, never>>> {
      const scope = options.scope ?? "global"
      const current = readStoredSession(config)
      if (scope !== "local" && current?.access_token) {
        await authRequest(config, "/logout", {
          method: "POST",
          accessToken: current.access_token,
        })
      }
      if (scope !== "others") {
        writeStoredSession(config, null)
        notifyAuthListeners("SIGNED_OUT", null)
      }
      return { data: {}, error: null }
    },

    async setSession(tokens: {
      access_token: string
      refresh_token: string
    }): Promise<AuthResult<{ session: AuthSession | null; user: AuthUser | null }>> {
      const now = Math.floor(Date.now() / 1000)
      const exp = expiresAtFromToken(tokens.access_token)
      let session: AuthSession | null = null

      if (exp != null && exp <= now) {
        const { data, error } = await authRequest<Record<string, unknown>>(config, "/token?grant_type=refresh_token", {
          method: "POST",
          body: JSON.stringify({ refresh_token: tokens.refresh_token }),
        })
        if (error) return { data: { session: null, user: null }, error }
        session = sessionFromAuthResponse(data)
      } else {
        const user = (await fetchUser(config, tokens.access_token)) ?? undefined
        session = {
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
          expires_at: exp,
          user,
        }
      }

      if (!session) return { data: { session: null, user: null }, error: { message: "Respuesta de sesión inválida" } }
      const persisted = await persistSession(config, session, "SIGNED_IN")
      return { data: { session: persisted, user: persisted.user ?? null }, error: null }
    },

    async exchangeCodeForSession(
      authCode: string,
    ): Promise<AuthResult<{ session: AuthSession | null; user: AuthUser | null }>> {
      const codeVerifierRaw =
        typeof window !== "undefined"
          ? window.localStorage.getItem(`${config.storageKey}-code-verifier`)
          : null
      const codeVerifier = codeVerifierRaw?.split("/")[0] ?? ""
      const { data, error } = await authRequest<Record<string, unknown>>(config, "/token?grant_type=pkce", {
        method: "POST",
        body: JSON.stringify({ auth_code: authCode, code_verifier: codeVerifier }),
      })
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(`${config.storageKey}-code-verifier`)
      }
      if (error) return { data: { session: null, user: null }, error }
      const session = sessionFromAuthResponse(data)
      if (!session) return { data: { session: null, user: null }, error: { message: "Respuesta de sesión inválida" } }
      const persisted = await persistSession(config, session, "SIGNED_IN")
      return { data: { session: persisted, user: persisted.user ?? null }, error: null }
    },

    async resend(params: { type: "signup" | "email_change"; email: string }): Promise<AuthResult<Record<string, never>>> {
      const { error } = await authRequest(config, "/resend", {
        method: "POST",
        body: JSON.stringify({ type: params.type, email: params.email }),
      })
      return { data: {}, error }
    },

    onAuthStateChange(callback: AuthStateChangeCallback): { data: { subscription: AuthSubscription } } {
      listeners.add(callback)
      const session = readStoredSession(config)
      callback("INITIAL_SESSION", session)
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              listeners.delete(callback)
            },
          },
        },
      }
    },
  }
}

export type BrowserAuthApi = ReturnType<typeof createBrowserAuthApi>

export type BrowserAuthClient = {
  auth: BrowserAuthApi
}

export function getSupabaseBrowserClient(): BrowserAuthClient | null {
  const config = authConfigFromEnv()
  if (!config) return null
  if (!cachedClient) {
    cachedClient = { auth: createBrowserAuthApi(config) }
  }
  return cachedClient
}

export async function getSupabaseSession(client: BrowserAuthClient): Promise<AuthSession | null> {
  try {
    const { data, error } = await client.auth.getSession()
    if (error) {
      if (/invalid refresh token|refresh token not found/i.test(error.message)) {
        await client.auth.signOut({ scope: "local" })
        return null
      }
      throw new Error(error.message)
    }
    return data.session
  } catch (error) {
    if (error instanceof Error && /invalid refresh token|refresh token not found/i.test(error.message)) {
      await client.auth.signOut({ scope: "local" })
      return null
    }
    throw error
  }
}

export async function refreshSupabaseSession(client: BrowserAuthClient): Promise<AuthSession | null> {
  try {
    const { data, error } = await client.auth.refreshSession()
    if (error) {
      if (/invalid refresh token|refresh token not found/i.test(error.message)) {
        await client.auth.signOut({ scope: "local" })
        return null
      }
      throw new Error(error.message)
    }
    return data.session
  } catch (error) {
    if (error instanceof Error && /invalid refresh token|refresh token not found/i.test(error.message)) {
      await client.auth.signOut({ scope: "local" })
      return null
    }
    throw error
  }
}

/** Test helper */
export function resetBrowserAuthClientForTests() {
  cachedClient = null
  listeners.clear()
}
