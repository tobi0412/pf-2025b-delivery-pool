import type { User } from '@supabase/supabase-js';
import {
  appRoleFromUser,
  isRiderAccount,
  isBusinessAccount,
} from '../src/utils/auth-roles';
import {
  APP_ROLE_METADATA_KEY,
  APP_ROLE_RIDER,
  APP_ROLE_BUSINESS,
} from '../src/constants/auth-roles';

describe('auth-roles', () => {
  const riderUser = {
    user_metadata: { [APP_ROLE_METADATA_KEY]: APP_ROLE_RIDER },
  } as User;

  const businessUser = {
    user_metadata: { [APP_ROLE_METADATA_KEY]: APP_ROLE_BUSINESS },
  } as User;

  it('appRoleFromUser lee app_role del metadata', () => {
    expect(appRoleFromUser(riderUser)).toBe(APP_ROLE_RIDER);
    expect(appRoleFromUser(null)).toBeUndefined();
    expect(appRoleFromUser({ user_metadata: {} } as User)).toBeUndefined();
  });

  it('isRiderAccount e isBusinessAccount discriminan roles', () => {
    expect(isRiderAccount(riderUser)).toBe(true);
    expect(isRiderAccount(businessUser)).toBe(false);
    expect(isBusinessAccount(businessUser)).toBe(true);
    expect(isBusinessAccount(riderUser)).toBe(false);
  });
});
