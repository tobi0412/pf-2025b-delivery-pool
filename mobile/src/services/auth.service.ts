import type { Session, User } from '@supabase/supabase-js';
import api from './api.service';
import { supabase } from '../lib/supabaseClient';
import { RepartidorResponse, VehicleType } from '../types/repartidor';
import { APP_ROLE_RIDER } from '../constants/auth-roles';
import { isRiderAccount } from '../utils/auth-roles';
import {
  savePendingRegistration,
  loadPendingRegistration,
  clearPendingRegistration,
} from './pending-registration';

/** Donde cae el link del mail de confirmación (web /auth/callback, no el login de comercio). */
function getEmailRedirectUrl(): string | undefined {
  const url = process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL?.trim();
  return url || undefined;
}

export type RegisterRiderInput = {
  first_name: string;
  surname: string;
  email: string;
  phone: string;
  password: string;
  identification: string;
  type: VehicleType;
  license_plate: string;
  payout_cbu: string;
  payout_alias?: string;
};

function assertSupabase() {
  if (!supabase) {
    throw new Error(
      'Supabase no configurado. Agregá EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en mobile/.env',
    );
  }
  return supabase;
}

async function rejectIfBusinessAccount(user: User) {
  if (isRiderAccount(user)) return;
  await supabase?.auth.signOut();
  throw new Error('Esta cuenta es de comercio. Iniciá sesión desde la web DeliveryPool.');
}

export async function vincularCuentaRepartidor(): Promise<void> {
  await api.post('/riders/link-account');
}

export async function obtenerRepartidorActual(): Promise<RepartidorResponse> {
  const response = await api.get<RepartidorResponse>('/riders/me');
  return response.data;
}

async function vincularYRecargarPerfil(): Promise<RepartidorResponse> {
  await vincularCuentaRepartidor();
  return obtenerRepartidorActual();
}

async function crearPerfilRepartidor(input: RegisterRiderInput): Promise<void> {
  await api.post('/riders', {
    first_name: input.first_name.trim(),
    surname: input.surname.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    identification: input.identification.trim(),
    type: input.type,
    license_plate: input.license_plate.trim(),
    payout_cbu: input.payout_cbu.replace(/\s+/g, ''),
    payout_alias: input.payout_alias?.trim() || null,
    active: true,
  });
}

/** Tras login/registro: obtiene /me, vincula por email o crea perfil si hace falta. */
export async function asegurarPerfilYVincular(
  input?: RegisterRiderInput,
): Promise<RepartidorResponse> {
  const pending = input ?? (await loadPendingRegistration()) ?? undefined;

  try {
    const me = await obtenerRepartidorActual();
    await clearPendingRegistration();
    return me;
  } catch (meErr: unknown) {
    const meStatus = (meErr as { response?: { status?: number } })?.response?.status;
    if (meStatus !== 404) throw meErr;
  }

  try {
    const linked = await vincularYRecargarPerfil();
    await clearPendingRegistration();
    return linked;
  } catch (linkErr: unknown) {
    const linkStatus = (linkErr as { response?: { status?: number } })?.response?.status;
    if (linkStatus === 409) {
      throw linkErr;
    }
    if (linkStatus === 404 && pending) {
      try {
        await crearPerfilRepartidor(pending);
      } catch (createErr: unknown) {
        const createStatus = (createErr as { response?: { status?: number } })?.response?.status;
        if (createStatus === 409) {
          // Perfil ya existe (re-registro): vincular, no crear otro.
        } else {
          throw createErr;
        }
      }
      const created = await vincularYRecargarPerfil();
      await clearPendingRegistration();
      return created;
    }
  }

  throw new Error(
    'No se encontró tu perfil de repartidor. Si ya te registraste antes, usá «Iniciar sesión».',
  );
}

export async function iniciarSesion(
  email: string,
  password: string,
): Promise<{ session: Session; repartidor: RepartidorResponse }> {
  const sb = assertSupabase();
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  if (!data.user || !data.session) {
    throw new Error('No se pudo iniciar sesión.');
  }
  await rejectIfBusinessAccount(data.user);
  const repartidor = await asegurarPerfilYVincular();
  return { session: data.session, repartidor };
}

export async function registrarRepartidor(
  input: RegisterRiderInput,
): Promise<{ needsEmailConfirmation: boolean; repartidor?: RepartidorResponse }> {
  const sb = assertSupabase();
  const { data, error } = await sb.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      data: { app_role: APP_ROLE_RIDER },
      emailRedirectTo: getEmailRedirectUrl(),
    },
  });
  if (error) {
    if (error.code === 'user_already_exists' || /already registered/i.test(error.message)) {
      throw new Error(
        'Ese email ya está registrado. Usá «Iniciar sesión» para entrar con tu cuenta existente.',
      );
    }
    throw error;
  }

  if (!data.session) {
    await savePendingRegistration(input);
    return { needsEmailConfirmation: true };
  }

  if (data.user) {
    await rejectIfBusinessAccount(data.user);
  }

  const repartidor = await asegurarPerfilYVincular(input);
  return { needsEmailConfirmation: false, repartidor };
}

export async function cerrarSesionSupabase(): Promise<void> {
  const sb = assertSupabase();
  await sb.auth.signOut();
}

export function onAuthStateChange(
  callback: (session: Session | null) => void,
): { unsubscribe: () => void } {
  const sb = assertSupabase();
  const { data } = sb.auth.onAuthStateChange((_event, session) => {
    callback(session);
  });
  return { unsubscribe: () => data.subscription.unsubscribe() };
}

export async function obtenerSesionActual(): Promise<Session | null> {
  const sb = assertSupabase();
  const { data } = await sb.auth.getSession();
  return data.session;
}
