import type { AuthSession } from "@/lib/supabase/browser-auth-types"
import { isAdminAccount, isRiderAccount } from "@/lib/auth-roles"

export type AuthRedirectContext = "login" | "home" | "liquidaciones" | "commerce"

export function resolveAuthRedirect(
  session: AuthSession | null,
  context: AuthRedirectContext,
): string | null {
  if (context === "login") {
    if (session && !isRiderAccount(session.user)) {
      return "/"
    }
    return null
  }

  if (context === "home") {
    if (!session) return "/login"
    if (isRiderAccount(session.user)) return "/login?cuenta=repartidor"
    if (isAdminAccount(session.user)) return "/pools"
    return null
  }

  if (context === "liquidaciones") {
    if (!session) return "/login"
    if (isRiderAccount(session.user)) return "/login?cuenta=repartidor"
    return null
  }

  if (context === "commerce") {
    if (!session) return "/login"
    if (isRiderAccount(session.user)) return "/"
    return null
  }

  const _exhaustive: never = context
  return _exhaustive
}
