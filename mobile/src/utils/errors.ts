import type { AuthError } from '@supabase/supabase-js';
import axios from 'axios';
import { formatDevApiConnectionHint, isAxiosNetworkError } from './dev-api-hint';

/** Mensaje legible para errores de Supabase Auth o Axios. */
export function formatAppError(error: unknown): string {
  if (!error) return 'Error desconocido';

  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string; error?: string } | undefined;
    const apiMsg = data?.message?.trim() || data?.error?.trim();
    if (apiMsg && apiMsg !== 'Not Found') return apiMsg;
    if (error.response?.status === 401) {
      return 'No autorizado. Reiniciá sesión o confirmá tu email en Supabase.';
    }
    if (error.response?.status === 404) {
      return 'No se encontró el recurso en el servidor. ¿Está levantada la API?';
    }
    if (error.response?.status === 409) {
      return 'No se pudo completar la acción por un conflicto con el estado actual.';
    }
    if (error.message === 'Network Error') {
      return formatDevApiConnectionHint();
    }
    if (error.response?.status) {
      return `Error del servidor (${error.response.status}).`;
    }
  }

  if (isAxiosNetworkError(error)) {
    return formatDevApiConnectionHint();
  }

  const auth = error as AuthError;
  if (auth.message && (auth.status || auth.code) && !axios.isAxiosError(error)) {
    const code = auth.code ?? '';
    if (code === 'user_already_exists' || /already registered/i.test(auth.message)) {
      return 'Ese email ya está registrado. Usá «Iniciar sesión» o recuperá la contraseña.';
    }
    if (code === 'email_address_invalid' || /invalid email/i.test(auth.message)) {
      return 'El email no es válido. Revisá que esté bien escrito (el símbolo + está permitido).';
    }
    if (code === 'weak_password' || /password/i.test(auth.message)) {
      return 'La contraseña es débil. Usá al menos 8 caracteres con letras y números.';
    }
    if (/rate limit/i.test(auth.message)) {
      return 'Demasiados intentos. Esperá unos minutos y probá de nuevo.';
    }
    if (/email not confirmed/i.test(auth.message)) {
      return 'Confirmá tu email (revisá la bandeja de entrada) y después iniciá sesión.';
    }
    return auth.message;
  }

  if (error instanceof Error && !error.message.startsWith('Request failed with status code')) {
    return error.message;
  }
  return String(error);
}
