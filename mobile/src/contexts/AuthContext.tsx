import React, {
  createContext,
  use,
  useReducer,
  useEffect,
  ReactNode,
  useCallback,
  useRef,
  useMemo,
} from 'react';
import axios from 'axios';
import type { Session } from '@supabase/supabase-js';
import { RepartidorResponse } from '../types/repartidor';
import { repartidorApi } from '../services/repartidor.service';
import { shiftApi } from '../services/shift.service';
import {
  iniciarSesion,
  registrarRepartidor,
  cerrarSesionSupabase,
  obtenerSesionActual,
  onAuthStateChange,
  asegurarPerfilYVincular,
  RegisterRiderInput,
} from '../services/auth.service';
import { isRiderAccount } from '../utils/auth-roles';
import { supabase } from '../lib/supabaseClient';
import {
  formatDevApiConnectionHint,
  isAxiosNetworkError,
} from '../utils/dev-api-hint';
import { registerRiderPushToken } from '../services/push-notification.service';
import {
  saveRiderProfile,
  loadRiderProfile,
  clearRiderProfile,
} from '../offline/rider-profile-cache';

interface AuthContextType {
  session: Session | null;
  repartidor: RepartidorResponse | null;
  loading: boolean;
  iniciarSesion: (email: string, password: string) => Promise<void>;
  registrar: (input: RegisterRiderInput) => Promise<{ needsEmailConfirmation: boolean }>;
  cerrarSesion: () => Promise<void>;
  recargarRepartidor: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

type AuthState = {
  session: Session | null;
  repartidor: RepartidorResponse | null;
  loading: boolean;
};

type AuthAction =
  | { type: 'reset_no_supabase' }
  | { type: 'auth_change'; session: Session | null; repartidor: RepartidorResponse | null; loading: boolean }
  | { type: 'set_repartidor'; repartidor: RepartidorResponse | null }
  | { type: 'set_loading'; loading: boolean }
  | { type: 'signed_in'; session: Session; repartidor: RepartidorResponse }
  | { type: 'signed_out' };

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'reset_no_supabase':
      return { session: null, repartidor: null, loading: false };
    case 'auth_change':
      return {
        session: action.session,
        repartidor: action.repartidor,
        loading: action.loading,
      };
    case 'set_repartidor':
      return { ...state, repartidor: action.repartidor };
    case 'set_loading':
      return { ...state, loading: action.loading };
    case 'signed_in':
      return { session: action.session, repartidor: action.repartidor, loading: false };
    case 'signed_out':
      return { session: null, repartidor: null, loading: false };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}

function logPerfilError(err: unknown) {
  if (isAxiosNetworkError(err)) {
    console.error('Error cargando repartidor:', formatDevApiConnectionHint());
    return;
  }
  if (axios.isAxiosError(err) && err.response?.data) {
    console.error('Error cargando repartidor:', err.response.status, err.response.data);
    return;
  }
  console.error('Error cargando repartidor:', err);
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [auth, dispatchAuth] = useReducer(authReducer, {
    session: null,
    repartidor: null,
    loading: true,
  });
  const { session, repartidor, loading } = auth;
  const perfilLoadRef = useRef<Promise<void> | null>(null);

  const cargarRepartidorSesion = useCallback(async (activeSession: Session | null) => {
    if (!activeSession?.user) {
      dispatchAuth({ type: 'set_repartidor', repartidor: null });
      return;
    }
    if (!isRiderAccount(activeSession.user)) {
      dispatchAuth({ type: 'set_repartidor', repartidor: null });
      return;
    }
    if (perfilLoadRef.current) {
      await perfilLoadRef.current;
      return;
    }
    perfilLoadRef.current = (async () => {
      try {
        const perfil = await asegurarPerfilYVincular();
        dispatchAuth({ type: 'set_repartidor', repartidor: perfil });
        await saveRiderProfile(perfil);
      } catch (err) {
        if (isAxiosNetworkError(err)) {
          const cached = await loadRiderProfile();
          if (cached) {
            dispatchAuth({ type: 'set_repartidor', repartidor: cached });
            return;
          }
        }
        throw err;
      }
    })();
    try {
      await perfilLoadRef.current;
    } finally {
      perfilLoadRef.current = null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    if (!supabase) {
      dispatchAuth({ type: 'reset_no_supabase' });
      return () => {
        mounted = false;
      };
    }

    const { unsubscribe } = onAuthStateChange((nextSession) => {
      if (!mounted) return;
      if (!nextSession?.user || !isRiderAccount(nextSession.user)) {
        dispatchAuth({
          type: 'auth_change',
          session: nextSession,
          repartidor: null,
          loading: false,
        });
        return;
      }
      dispatchAuth({
        type: 'auth_change',
        session: nextSession,
        repartidor: null,
        loading: true,
      });
      void cargarRepartidorSesion(nextSession)
        .then(() => registerRiderPushToken().catch((err) => console.warn('Push token:', err)))
        .catch(async (err) => {
          if (isAxiosNetworkError(err)) {
            const cached = await loadRiderProfile();
            if (cached) {
              dispatchAuth({
                type: 'auth_change',
                session: nextSession,
                repartidor: cached,
                loading: false,
              });
              return;
            }
          }
          logPerfilError(err);
          dispatchAuth({
            type: 'auth_change',
            session: nextSession,
            repartidor: null,
            loading: false,
          });
        })
        .finally(() => {
          if (mounted) dispatchAuth({ type: 'set_loading', loading: false });
        });
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [cargarRepartidorSesion]);

  const handleIniciarSesion = useCallback(async (email: string, password: string) => {
    const { session: newSession, repartidor: perfil } = await iniciarSesion(email, password);
    dispatchAuth({ type: 'signed_in', session: newSession, repartidor: perfil });
    await saveRiderProfile(perfil);
    try {
      await registerRiderPushToken();
    } catch (err) {
      console.warn('No se pudo registrar push token:', err);
    }
  }, []);

  const handleRegistrar = useCallback(async (input: RegisterRiderInput) => {
    const result = await registrarRepartidor(input);
    if (result.repartidor && !result.needsEmailConfirmation) {
      const current = await obtenerSesionActual();
      dispatchAuth({ type: 'signed_in', session: current!, repartidor: result.repartidor });
      await saveRiderProfile(result.repartidor);
    }
    return { needsEmailConfirmation: result.needsEmailConfirmation };
  }, []);

  const cerrarSesion = useCallback(async () => {
    try {
      if (repartidor) {
        const bookings = await shiftApi.myReservations();
        const active = bookings.find((b) => b.checked_in && !b.checked_out_at);
        if (active) {
          await shiftApi.checkOut(active.id);
        }
      }
    } catch (error) {
      console.error('Error cerrando turno activo:', error);
    }
    await cerrarSesionSupabase();
    await clearRiderProfile();
    dispatchAuth({ type: 'signed_out' });
  }, [repartidor]);

  const recargarRepartidor = useCallback(async () => {
    if (!session?.user || !isRiderAccount(session.user)) return;
    try {
      const actual = await repartidorApi.obtenerMe();
      const [cash] = await Promise.all([
        repartidorApi.obtenerSaldoEfectivo(actual.id),
      ]);
      const updated = {
        ...actual,
        current_cash_amount: Number(cash.current_cash_amount),
        cash_limit: Number(cash.cash_limit),
        cash_settlement_blocked: cash.cash_settlement_blocked,
      };
      dispatchAuth({ type: 'set_repartidor', repartidor: updated });
      await saveRiderProfile(updated);
    } catch (err) {
      if (isAxiosNetworkError(err)) {
        return;
      }
      throw err;
    }
  }, [session]);

  const contextValue = useMemo(
    () => ({
      session,
      repartidor,
      loading,
      iniciarSesion: handleIniciarSesion,
      registrar: handleRegistrar,
      cerrarSesion,
      recargarRepartidor,
    }),
    [
      session,
      repartidor,
      loading,
      handleIniciarSesion,
      handleRegistrar,
      cerrarSesion,
      recargarRepartidor,
    ],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = use(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  }
  return context;
}
