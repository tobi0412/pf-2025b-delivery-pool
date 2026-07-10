import type {
  AuthChangeEvent,
  AuthError,
  AuthResult,
  AuthSession,
  AuthStateChangeCallback,
  AuthSubscription,
  AuthUser,
} from "@/lib/supabase/browser-auth-types"
import {
  expiresAtFromToken,
  sessionFromAuthResponse,
  supabaseAuthConfigFromEnv,
  userFromAccessToken,
} from "@/lib/supabase/auth-session-utils"

type AuthConfig = {
  url: string
  anonKey: string
  authUrl: string
  storageKey: string
}

type StoredSession = Omit<AuthSession, "user"> & { user?: AuthUser }

const listeners = new Set<AuthStateChangeCallback>()
let cachedClient: BrowserAuthClient | null = null
let memorySession: AuthSession | null = null
let hydrationPromise: Promise<AuthSession | null> | null = null
let legacyStorageCleared = false

function authConfigFromEnv(): AuthConfig | null {
  const config = supabaseAuthConfigFromEnv()
  if (!config) return null
  return {
    url: config.url,
    anonKey: config.anonKey,
    authUrl: config.authUrl,
    storageKey: `sb-${config.projectRef}-auth-token`,
  }
}

function clearLegacyLocalStorage(config: AuthConfig) {
  if (legacyStorageCleared || typeof window === "undefined") return
  legacyStorageCleared = true
  window.localStorage.removeItem(config.storageKey)
  window.localStorage.removeItem(`${config.storageKey}-code-verifier`)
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

function readMemorySession(): AuthSession | null {
  return memorySession
}

async function hydrateSessionFromServer(): Promise<AuthSession | null> {
  if (typeof window === "undefined") return null
  if (memorySession) return memorySession
  if (hydrationPromise) return hydrationPromise

  hydrationPromise = (async () => {
    try {
      const response = await fetch("/api/auth/session", { method: "GET", credentials: "same-origin" })
      if (!response.ok) return null
      const payload = (await response.json()) as { session?: AuthSession | null }
      memorySession = payload.session ?? null
      return memorySession
    } catch {
      return null
    } finally {
      hydrationPromise = null
    }
  })()

  return hydrationPromise
}

async function readStoredSession(_config: AuthConfig): Promise<AuthSession | null> {
  const cached = readMemorySession()
  if (cached) return cached
  return hydrateSessionFromServer()
}

async function writeStoredSession(config: AuthConfig, session: StoredSession | null) {
  if (typeof window === "undefined") return

  clearLegacyLocalStorage(config)
  memorySession = session

  if (!session) {
    await fetch("/api/auth/session", { method: "DELETE", credentials: "same-origin" }).catch(() => undefined)
    return
  }

  await fetch("/api/auth/session", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(session),
  }).catch(() => undefined)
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
  await writeStoredSession(config, stored)
  notifyAuthListeners(event, session)
  return session
}

function createBrowserAuthApi(config: AuthConfig) {
  clearLegacyLocalStorage(config)

  return {
    async getSession(): Promise<AuthResult<{ session: AuthSession | null }>> {
      const session = await readStoredSession(config)
      return { data: { session }, error: null }
    },

    async refreshSession(): Promise<AuthResult<{ session: AuthSession | null }>> {
      const current = await readStoredSession(config)
      if (!current?.refresh_token) {
        return { data: { session: null }, error: null }
      }
      const { data, error } = await authRequest<Record<string, unknown>>(config, "/token?grant_type=refresh_token", {
        method: "POST",
        body: JSON.stringify({ refresh_token: current.refresh_token }),
      })
      if (error) {
        if (error.status === 401 || /invalid refresh token|refresh token not found/i.test(error.message)) {
          await writeStoredSession(config, null)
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
      const current = await readStoredSession(config)
      if (scope !== "local" && current?.access_token) {
        await authRequest(config, "/logout", {
          method: "POST",
          accessToken: current.access_token,
        })
      }
      if (scope !== "others") {
        await writeStoredSession(config, null)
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
          ? window.sessionStorage.getItem(`${config.storageKey}-code-verifier`)
          : null
      const codeVerifier = codeVerifierRaw?.split("/")[0] ?? ""
      const { data, error } = await authRequest<Record<string, unknown>>(config, "/token?grant_type=pkce", {
        method: "POST",
        body: JSON.stringify({ auth_code: authCode, code_verifier: codeVerifier }),
      })
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(`${config.storageKey}-code-verifier`)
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
      const session = readMemorySession()
      callback("INITIAL_SESSION", session)
      void hydrateSessionFromServer().then((hydrated) => {
        if (hydrated && hydrated !== session) {
          callback("INITIAL_SESSION", hydrated)
        }
      })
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
  memorySession = null
  hydrationPromise = null
  legacyStorageCleared = false
  listeners.clear()
}
