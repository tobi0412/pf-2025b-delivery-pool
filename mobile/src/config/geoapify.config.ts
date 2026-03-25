import Constants from 'expo-constants';

/**
 * Clave Geoapify (misma que web: `NEXT_PUBLIC_GEOAPIFY_API_KEY`).
 *
 * Prioridad `extra` (rellenado en `app.config.js` con `dotenv`, necesario si `EXPO_NO_DOTENV=1` en Docker)
 * y luego variables inyectadas por Metro (`EXPO_PUBLIC_*`).
 */
export function getGeoapifyApiKey(): string {
  const extra = Constants.expoConfig?.extra as
    | { geoapifyApiKey?: string }
    | undefined;
  const fromExtra = extra?.geoapifyApiKey?.trim();
  const fromExpoPublic = process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY?.trim();
  const fromNextPublic = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY?.trim();
  return fromExtra || fromExpoPublic || fromNextPublic || '';
}
