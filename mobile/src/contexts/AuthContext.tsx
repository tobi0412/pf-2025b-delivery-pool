import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RepartidorResponse } from '../types/repartidor';
import { repartidorApi } from '../services/repartidor.service';
// Cuenta de repartidor = app móvil; comercio = web. Con Supabase en mobile, usar APP_ROLE_RIDER en user_metadata (ver constants/auth-roles).

interface AuthContextType {
  repartidor: RepartidorResponse | null;
  loading: boolean;
  seleccionarRepartidor: (repartidor: RepartidorResponse) => Promise<void>;
  cerrarSesion: () => Promise<void>;
  recargarRepartidor: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY = '@deliverypool:repartidor';

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [repartidor, setRepartidor] = useState<RepartidorResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Cargar repartidor guardado al iniciar
  useEffect(() => {
    cargarRepartidorGuardado();
  }, []);

  const cargarRepartidorGuardado = async () => {
    try {
      const repartidorGuardado = await AsyncStorage.getItem(STORAGE_KEY);
      if (repartidorGuardado) {
        const repartidorData = JSON.parse(repartidorGuardado);
        
        // Verificar que el repartidor todavía existe en el backend
        try {
          const repartidorActual = await repartidorApi.obtenerPorId(repartidorData.id);
          // Solo cargar el repartidor, NO marcarlo como disponible automáticamente
          // El repartidor debe estar explícitamente activo en la app para estar disponible
          setRepartidor(repartidorActual);
        } catch (error) {
          // Si el repartidor ya no existe, limpiar storage
          console.log('Repartidor guardado ya no existe, limpiando...');
          await AsyncStorage.removeItem(STORAGE_KEY);
          setRepartidor(null);
        }
      }
    } catch (error) {
      console.error('Error cargando repartidor guardado:', error);
    } finally {
      setLoading(false);
    }
  };

  const seleccionarRepartidor = async (nuevoRepartidor: RepartidorResponse) => {
    try {
      // Marcar al repartidor como disponible al seleccionar su perfil
      const repartidorDisponible = await repartidorApi.marcarDisponible(nuevoRepartidor.id);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(repartidorDisponible));
      setRepartidor(repartidorDisponible);
    } catch (error) {
      console.error('Error guardando repartidor:', error);
      throw error;
    }
  };

  const cerrarSesion = async () => {
    try {
      // Marcar al repartidor como no disponible al cerrar sesión
      if (repartidor) {
        await repartidorApi.marcarNoDisponible(repartidor.id);
      }
      await AsyncStorage.removeItem(STORAGE_KEY);
      setRepartidor(null);
    } catch (error) {
      console.error('Error cerrando sesión:', error);
      // Aunque falle, limpiar el estado local
      await AsyncStorage.removeItem(STORAGE_KEY);
      setRepartidor(null);
    }
  };

  const recargarRepartidor = async () => {
    if (!repartidor) return;
    
    try {
      console.log('🔄 Recargando repartidor...', repartidor.id);
      const repartidorActual = await repartidorApi.obtenerPorId(repartidor.id);
      console.log('✅ Repartidor recargado.');
      
      // Crear un nuevo objeto para forzar el re-render
      const repartidorActualizado = { ...repartidorActual };
      setRepartidor(repartidorActualizado);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(repartidorActualizado));
      
      console.log('💾 Estado actualizado en almacenamiento local');
    } catch (error) {
      console.error('❌ Error recargando repartidor:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        repartidor,
        loading,
        seleccionarRepartidor,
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

