import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  useCallback,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { RepartidorResponse } from '../types/repartidor';
import { repartidorApi } from '../services/repartidor.service';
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

  const cargarRepartidorSesion = useCallback(async (activeSession: Session | null) => {
    if (!activeSession?.user) {
      setRepartidor(null);
      return;
    }
    if (!isRiderAccount(activeSession.user)) {
      setRepartidor(null);
      return;
    }
    const perfil = await asegurarPerfilYVincular();
    setRepartidor(perfil);
  }, []);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      try {
        if (!supabase) {
          setSession(null);
          setRepartidor(null);
          return;
        }
        const current = await obtenerSesionActual();
        if (!mounted) return;
        setSession(current);
        if (current?.user && isRiderAccount(current.user)) {
          await cargarRepartidorSesion(current);
        } else {
          setRepartidor(null);
        }
      } catch (error) {
        console.error('Error restaurando sesión:', error);
        setRepartidor(null);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void init();

    if (!supabase) {
      return () => {
        mounted = false;
      };
    }

    const { unsubscribe } = onAuthStateChange((nextSession) => {
      setSession(nextSession);
      if (!nextSession?.user || !isRiderAccount(nextSession.user)) {
        setRepartidor(null);
        return;
      }
      void cargarRepartidorSesion(nextSession).catch((err) => {
        console.error('Error cargando repartidor:', err);
        setRepartidor(null);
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
  };

  const handleRegistrar = async (input: RegisterRiderInput) => {
    const result = await registrarRepartidor(input);
    if (result.repartidor && !result.needsEmailConfirmation) {
      const current = await obtenerSesionActual();
      setSession(current);
      setRepartidor(result.repartidor);
    }
    return { needsEmailConfirmation: result.needsEmailConfirmation };
  };

  const cerrarSesion = async () => {
    try {
      if (repartidor) {
        await repartidorApi.marcarNoDisponible(repartidor.id);
      }
    } catch (error) {
      console.error('Error marcando no disponible:', error);
    }
    await cerrarSesionSupabase();
    setSession(null);
    setRepartidor(null);
  };

  const recargarRepartidor = async () => {
    if (!repartidor) return;
    const actual = await repartidorApi.obtenerPorId(repartidor.id);
    setRepartidor({ ...actual });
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
