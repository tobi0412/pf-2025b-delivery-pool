import { createClient, SupabaseClient, type Session } from "@supabase/supabase-js"

let browserClient: SupabaseClient | null = null

function isInvalidRefreshTokenError(error: unknown) {
  if (!(error instanceof Error)) return false
  const message = error.message.toLowerCase()
  return message.includes("invalid refresh token") || message.includes("refresh token not found")
}

async function clearLocalAuthSession(client: SupabaseClient) {
  await client.auth.signOut({ scope: "local" }).catch(() => undefined)
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    return null
  }
  if (!browserClient) {
    browserClient = createClient(url, anonKey)
  }
  return browserClient
}

export async function getSupabaseSession(client: SupabaseClient): Promise<Session | null> {
  try {
    const { data, error } = await client.auth.getSession()
    if (error) {
      if (isInvalidRefreshTokenError(error)) {
        await clearLocalAuthSession(client)
        return null
      }
      throw error
    }
    return data.session
  } catch (error) {
    if (isInvalidRefreshTokenError(error)) {
      await clearLocalAuthSession(client)
      return null
    }
    throw error
  }
}

export async function refreshSupabaseSession(client: SupabaseClient): Promise<Session | null> {
  try {
    const { data, error } = await client.auth.refreshSession()
    if (error) {
      if (isInvalidRefreshTokenError(error)) {
        await clearLocalAuthSession(client)
        return null
      }
      throw error
    }
    return data.session
  } catch (error) {
    if (isInvalidRefreshTokenError(error)) {
      await clearLocalAuthSession(client)
      return null
    }
    throw error
  }
}
