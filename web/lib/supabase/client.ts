export type {
  AuthChangeEvent,
  AuthError,
  AuthSession,
  AuthUser,
} from "@/lib/supabase/browser-auth-types"

export {
  getSupabaseBrowserClient,
  getSupabaseSession,
  refreshSupabaseSession,
  resetBrowserAuthClientForTests,
} from "@/lib/supabase/browser-auth"

export type { BrowserAuthClient } from "@/lib/supabase/browser-auth"

/** @deprecated Use AuthSession */
export type Session = import("@/lib/supabase/browser-auth-types").AuthSession

/** @deprecated Use AuthUser */
export type User = import("@/lib/supabase/browser-auth-types").AuthUser

/** @deprecated Use BrowserAuthClient */
export type SupabaseClient = import("@/lib/supabase/browser-auth").BrowserAuthClient
