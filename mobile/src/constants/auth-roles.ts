/**
 * Metadato Supabase `user_metadata.app_role` para la app de repartidores.
 * Al implementar registro/login con Supabase en mobile, usar signUp con:
 * `options: { data: { app_role: APP_ROLE_RIDER } }`
 */
export const APP_ROLE_METADATA_KEY = 'app_role' as const;
export const APP_ROLE_RIDER = 'rider' as const;
export const APP_ROLE_BUSINESS = 'business' as const;
