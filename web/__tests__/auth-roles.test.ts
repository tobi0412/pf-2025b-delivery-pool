import {
  APP_ROLE_ADMIN,
  APP_ROLE_BUSINESS,
  APP_ROLE_METADATA_KEY,
  APP_ROLE_RIDER,
  appRoleFromUser,
  isAdminAccount,
  isCommerceAccount,
  isRiderAccount,
} from '@/lib/auth-roles'
import type { AuthUser as User } from '@/lib/supabase/browser-auth-types'

function userWithRole(role: string | undefined): User {
  return {
    id: 'u1',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'test@example.com',
    user_metadata: role ? { [APP_ROLE_METADATA_KEY]: role } : {},
    app_metadata: {},
    created_at: '',
  } as User
}

describe('auth-roles', () => {
  it('lee rol desde metadata', () => {
    expect(appRoleFromUser(userWithRole(APP_ROLE_RIDER))).toBe(APP_ROLE_RIDER)
    expect(appRoleFromUser(userWithRole(undefined))).toBeUndefined()
    expect(appRoleFromUser(null)).toBeUndefined()
  })

  it('identifica cuentas rider, admin y comercio', () => {
    expect(isRiderAccount(userWithRole(APP_ROLE_RIDER))).toBe(true)
    expect(isAdminAccount(userWithRole(APP_ROLE_ADMIN))).toBe(true)
    expect(isCommerceAccount(userWithRole(APP_ROLE_BUSINESS))).toBe(true)
    expect(isCommerceAccount(userWithRole(undefined))).toBe(true)
    expect(isCommerceAccount(userWithRole(APP_ROLE_RIDER))).toBe(false)
  })
})
