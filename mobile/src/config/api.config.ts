import { Platform } from 'react-native';

/**
 * Configuración de la URL del Backend API
 * 
 * IMPORTANTE: La aplicación se ejecuta en el dispositivo físico del usuario.
 * Las peticiones HTTP se realizan desde el dispositivo, por lo que no se puede
 * utilizar localhost como dirección del backend.
 * 
 * La URL del backend debe configurarse mediante la variable de entorno
 * EXPO_PUBLIC_API_URL. Esta variable debe establecerse antes de ejecutar
 * la aplicación y no debe incluirse en el repositorio por razones de seguridad.
 * 
 * Configuración:
 * - Crear archivo .env en el directorio mobile/ con: EXPO_PUBLIC_API_URL=http://URL:8080
 * - O establecer la variable de entorno del sistema antes de ejecutar Docker
 */

const getBackendUrl = (): string => {
  // La URL del backend debe estar configurada mediante variable de entorno
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  
  if (!apiUrl || apiUrl.trim() === '') {
    const errorMsg = '❌ ERROR: EXPO_PUBLIC_API_URL no está configurada. ' +
      'Configure la variable de entorno EXPO_PUBLIC_API_URL con la URL del backend. ' +
      'Ejemplo: EXPO_PUBLIC_API_URL=http://192.168.0.77:8080';
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  console.log('✅ Usando EXPO_PUBLIC_API_URL:', apiUrl);
  return apiUrl.trim();
};

export const API_CONFIG = {
  BASE_URL: getBackendUrl(),
  API_BASE_URL: `${getBackendUrl()}/api`,
  WS_URL: `${getBackendUrl()}/ws`,
  TIMEOUT: 10000,
};

console.log('🔗 API Config:', {
  BASE_URL: API_CONFIG.BASE_URL,
  API_BASE_URL: API_CONFIG.API_BASE_URL,
  WS_URL: API_CONFIG.WS_URL,
});

