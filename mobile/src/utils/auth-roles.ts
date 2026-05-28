import type { User } from '@supabase/supabase-js';
import {
  APP_ROLE_METADATA_KEY,
  APP_ROLE_RIDER,
  APP_ROLE_BUSINESS,
} from '../constants/auth-roles';

export function appRoleFromUser(user: User | null | undefined): string | undefined {
  const v = user?.user_metadata?.[APP_ROLE_METADATA_KEY];
  return typeof v === 'string' ? v : undefined;
}

export function isRiderAccount(user: User | null | undefined): boolean {
  return appRoleFromUser(user) === APP_ROLE_RIDER;
}

export function isBusinessAccount(user: User | null | undefined): boolean {
  return appRoleFromUser(user) === APP_ROLE_BUSINESS;
}
