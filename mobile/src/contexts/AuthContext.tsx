import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  useCallback,
  useRef,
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

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [repartidor, setRepartidor] = useState<RepartidorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const perfilLoadRef = useRef<Promise<void> | null>(null);

  const logPerfilError = (err: unknown) => {
    if (isAxiosNetworkError(err)) {
      console.error('Error cargando repartidor:', formatDevApiConnectionHint());
      return;
    }
    if (axios.isAxiosError(err) && err.response?.data) {
      console.error('Error cargando repartidor:', err.response.status, err.response.data);
      return;
    }
    console.error('Error cargando repartidor:', err);
  };

  const cargarRepartidorSesion = useCallback(async (activeSession: Session | null) => {
    if (!activeSession?.user) {
      setRepartidor(null);
      return;
    }
    if (!isRiderAccount(activeSession.user)) {
      setRepartidor(null);
      return;
    }
    if (perfilLoadRef.current) {
      await perfilLoadRef.current;
      return;
    }
    perfilLoadRef.current = (async () => {
      try {
        const perfil = await asegurarPerfilYVincular();
        setRepartidor(perfil);
        await saveRiderProfile(perfil);
      } catch (err) {
        if (isAxiosNetworkError(err)) {
          const cached = await loadRiderProfile();
          if (cached) {
            setRepartidor(cached);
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
      setSession(null);
      setRepartidor(null);
      setLoading(false);
      return () => {
        mounted = false;
      };
    }

    const { unsubscribe } = onAuthStateChange((nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (!nextSession?.user || !isRiderAccount(nextSession.user)) {
        setRepartidor(null);
        setLoading(false);
        return;
      }
      void cargarRepartidorSesion(nextSession)
        .then(() => registerRiderPushToken().catch((err) => console.warn('Push token:', err)))
        .catch(async (err) => {
          if (isAxiosNetworkError(err)) {
            const cached = await loadRiderProfile();
            if (cached) {
              setRepartidor(cached);
              return;
            }
          }
          logPerfilError(err);
          setRepartidor(null);
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [cargarRepartidorSesion]);

  const handleIniciarSesion = async (email: string, password: string) => {
    const { session: newSession, repartidor: perfil } = await iniciarSesion(email, password);
    setSession(newSession);
    setRepartidor(perfil);
    await saveRiderProfile(perfil);
    try {
      await registerRiderPushToken();
    } catch (err) {
      console.warn('No se pudo registrar push token:', err);
    }
  };

  const handleRegistrar = async (input: RegisterRiderInput) => {
    const result = await registrarRepartidor(input);
    if (result.repartidor && !result.needsEmailConfirmation) {
      const current = await obtenerSesionActual();
      setSession(current);
      setRepartidor(result.repartidor);
      await saveRiderProfile(result.repartidor);
    }
    return { needsEmailConfirmation: result.needsEmailConfirmation };
  };

  const cerrarSesion = async () => {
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
    setSession(null);
    setRepartidor(null);
  };

  const recargarRepartidor = async () => {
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
      setRepartidor(updated);
      await saveRiderProfile(updated);
    } catch (err) {
      if (isAxiosNetworkError(err)) {
        return;
      }
      throw err;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        repartidor,
        loading,
        iniciarSesion: handleIniciarSesion,
        registrar: handleRegistrar,
        cerrarSesion,
        recargarRepartidor,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  }
  return context;
}
