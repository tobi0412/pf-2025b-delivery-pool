import type { AuthError } from '@supabase/supabase-js';
import { formatDevApiConnectionHint, isAxiosNetworkError } from './dev-api-hint';

/** Mensaje legible para errores de Supabase Auth o Axios. */
export function formatAppError(error: unknown): string {
  if (!error) return 'Error desconocido';

  const auth = error as AuthError;
  if (auth.message && (auth.status || auth.code)) {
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

  const axiosErr = error as {
    message?: string;
    response?: { status?: number; data?: { message?: string; error?: string } };
  };
  if (axiosErr.response) {
    const body = axiosErr.response.data;
    const apiMsg = body?.message ?? body?.error;
    if (apiMsg) return apiMsg;
    if (axiosErr.response.status === 401) {
      return 'No autorizado. Reiniciá sesión o confirmá tu email en Supabase.';
    }
    if (axiosErr.response.status === 404) {
      return 'No se encontró el recurso en el servidor. ¿Está levantada la API?';
    }
    if (axiosErr.response.status === 409) {
      return apiMsg ?? 'Ese email ya tiene un perfil de repartidor. Usá «Iniciar sesión».';
    }
    if (axiosErr.message === 'Network Error') {
      return formatDevApiConnectionHint();
    }
  }

  if (isAxiosNetworkError(error)) {
    return formatDevApiConnectionHint();
  }

  if (error instanceof Error) return error.message;
  return String(error);
}
