import axios from 'axios';
import Constants from 'expo-constants';
import { API_CONFIG } from '../config/api.config';

export function isAxiosNetworkError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  return error.message === 'Network Error' || error.code === 'ERR_NETWORK';
}

/** Texto para consola / Alert cuando el teléfono no alcanza el backend en dev. */
export function formatDevApiConnectionHint(): string {
  const api = API_CONFIG.BASE_URL;
  // Expo Go puede reportar isDevice=false en iPhone físico; la URL en API_CONFIG es la señal real.
  if (Constants.isDevice || !/localhost|127\.0\.0\.1/i.test(api)) {
    return (
      `No se pudo conectar al API (${api}).\n\n` +
      'En iPhone físico:\n' +
      '1. Mac y teléfono en la misma Wi‑Fi (no datos móviles ni red invitados).\n' +
      '2. Ajustes → Expo Go → Red local → activado.\n' +
      '3. Backend levantado (docker compose en api, puerto 8080).\n' +
      '4. Probá en Safari del iPhone: ' +
      api +
      '/api/pools (debe responder, aunque sea 401).\n' +
      '5. Si usás otra red, definí EXPO_PUBLIC_API_URL (ej. ngrok) en mobile/.env y reiniciá Metro.\n' +
      'Alternativa: npm run start:lan (misma Wi‑Fi).'
    );
  }
  return (
    `No se pudo conectar al API (${api}). ` +
    '¿Backend en :8080? Reiniciá Metro tras levantar Docker.'
  );
}
