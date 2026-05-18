const fs = require('fs');
const os = require('os');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '.env') });

const appJson = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'app.json'), 'utf8')
);

const geoapifyKey =
  (process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY || '').trim() ||
  (process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || '').trim() ||
  '';

/** IP LAN del Mac al arrancar Metro (funciona con tunnel o LAN en Expo Go). */
function pickDevApiUrl() {
  const fromEnv = (process.env.EXPO_PUBLIC_API_URL || '').trim();
  if (fromEnv && !/\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(fromEnv)) {
    return fromEnv.replace(/\/$/, '');
  }
  const port = (process.env.EXPO_PUBLIC_API_PORT || '8080').trim();
  for (const ifaces of Object.values(os.networkInterfaces())) {
    if (!ifaces) continue;
    for (const iface of ifaces) {
      if (iface.family !== 'IPv4' || iface.internal) continue;
      const { address } = iface;
      if (
        address.startsWith('192.168.') ||
        address.startsWith('10.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(address)
      ) {
        return `http://${address}:${port}`;
      }
    }
  }
  return `http://localhost:${port}`;
}

const apiDevUrl = pickDevApiUrl();
if (process.env.NODE_ENV !== 'production') {
  console.log('[app.config] API dev URL →', apiDevUrl);
}

module.exports = {
  expo: {
    ...appJson.expo,
    extra: {
      ...(appJson.expo?.extra || {}),
      geoapifyApiKey: geoapifyKey,
      apiDevUrl,
    },
  },
};
