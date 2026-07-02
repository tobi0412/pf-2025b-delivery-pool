export type AuthUserMetadata = Record<string, unknown>

export type AuthUser = {
  id: string
  email?: string
  user_metadata?: AuthUserMetadata
  app_metadata?: AuthUserMetadata
}

export type AuthSession = {
  access_token: string
  refresh_token: string
  expires_in?: number
  expires_at?: number
  token_type?: string
  user?: AuthUser
}

export type AuthError = {
  message: string
  status?: number
}

export type AuthResult<T> = {
  data: T
  error: AuthError | null
}

export type AuthChangeEvent =
  | "INITIAL_SESSION"
  | "SIGNED_IN"
  | "SIGNED_OUT"
  | "TOKEN_REFRESHED"
  | "USER_UPDATED"
  | "PASSWORD_RECOVERY"

export type AuthStateChangeCallback = (event: AuthChangeEvent, session: AuthSession | null) => void

export type AuthSubscription = {
  unsubscribe: () => void
}
