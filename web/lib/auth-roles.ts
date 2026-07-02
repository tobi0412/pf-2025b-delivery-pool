import type { AuthUser as User } from "@/lib/supabase/browser-auth-types"

/** Clave en `user.user_metadata` (Supabase). */
export const APP_ROLE_METADATA_KEY = "app_role" as const

/** Cuenta creada desde la web (comercio). */
export const APP_ROLE_BUSINESS = "business" as const

/** Cuenta creada desde la app móvil (repartidor). */
export const APP_ROLE_RIDER = "rider" as const

/** Cuenta administradora de pool, separada de comercios. */
export const APP_ROLE_ADMIN = "admin" as const

export function appRoleFromUser(user: User | null | undefined): string | undefined {
  const v = user?.user_metadata?.[APP_ROLE_METADATA_KEY]
  return typeof v === "string" ? v : undefined
}

/** Panel web: permitir comercios y cuentas sin metadata (creadas antes del rol). */
export function isRiderAccount(user: User | null | undefined): boolean {
  return appRoleFromUser(user) === APP_ROLE_RIDER
}

export function isAdminAccount(user: User | null | undefined): boolean {
  return appRoleFromUser(user) === APP_ROLE_ADMIN
}

export function isCommerceAccount(user: User | null | undefined): boolean {
  const role = appRoleFromUser(user)
  return role == null || role === APP_ROLE_BUSINESS
}
