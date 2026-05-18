import Constants from 'expo-constants';
import { Platform } from 'react-native';

const API_PORT = (process.env.EXPO_PUBLIC_API_PORT || '8080').trim();

function isPrivateLanHost(host: string): boolean {
  return (
    host.startsWith('192.168.') ||
    host.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  );
}

/** Solo hosts LAN reales; en tunnel debuggerHost puede ser *.exp.direct (no sirve para :8080). */
function parseLanHostFromExpo(): string | null {
  const candidates: (string | undefined)[] = [
    Constants.expoGo?.debuggerHost,
    Constants.expoConfig?.hostUri,
    (Constants.manifest as { debuggerHost?: string } | null)?.debuggerHost,
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const host = raw.replace(/^https?:\/\//, '').split(':')[0]?.trim();
    if (host && isPrivateLanHost(host)) {
      return host;
    }
  }
  return null;
}

function getApiDevUrlFromExtra(): string | null {
  const url = Constants.expoConfig?.extra?.apiDevUrl;
  if (typeof url === 'string' && url.trim()) {
    return url.trim().replace(/\/$/, '');
  }
  return null;
}

const getBackendUrl = (): string => {
  const explicit = process.env.EXPO_PUBLIC_API_URL?.trim();
  const normalizedExplicit = explicit?.replace(/\/$/, '');
  const explicitIsLocalhost =
    !!normalizedExplicit &&
    /\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(normalizedExplicit);

  if (__DEV__) {
    if (!Constants.isDevice) {
      if (Platform.OS === 'android') {
        const url = normalizedExplicit || `http://10.0.2.2:${API_PORT}`;
        console.log('✅ API (emulador Android):', url);
        return url;
      }
      const url =
        normalizedExplicit ||
        getApiDevUrlFromExtra() ||
        `http://localhost:${API_PORT}`;
      console.log('✅ API (simulador):', url);
      return url;
    }

    if (normalizedExplicit && !explicitIsLocalhost) {
      console.log('✅ API (EXPO_PUBLIC_API_URL):', normalizedExplicit);
      return normalizedExplicit;
    }

    const fromExtra = getApiDevUrlFromExtra();
    if (fromExtra && !/\/\/(localhost|127\.0\.0\.1)/i.test(fromExtra)) {
      console.log('✅ API (LAN del Mac vía app.config):', fromExtra);
      return fromExtra;
    }

    const lanHost = parseLanHostFromExpo();
    if (lanHost) {
      const url = `http://${lanHost}:${API_PORT}`;
      console.log('✅ API (auto debuggerHost):', url);
      return url;
    }
  }

  if (normalizedExplicit && !(explicitIsLocalhost && Constants.isDevice)) {
    return normalizedExplicit;
  }

  throw new Error(
    'No se pudo resolver la URL del API. Levantá el backend en :8080 y reiniciá Metro (npm start). ' +
      'Opcional: EXPO_PUBLIC_API_URL=http://TU_IP:8080 en mobile/.env',
  );
};

const baseUrl = getBackendUrl();

export const API_CONFIG = {
  BASE_URL: baseUrl,
  API_BASE_URL: `${baseUrl}/api`,
  WS_URL: `${baseUrl}/ws`,
  TIMEOUT: 10000,
};

if (__DEV__) {
  console.log('🔗 API Config:', {
    BASE_URL: API_CONFIG.BASE_URL,
    API_BASE_URL: API_CONFIG.API_BASE_URL,
    WS_URL: API_CONFIG.WS_URL,
  });
}
