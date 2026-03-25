const fs = require('fs');
const path = require('path');

// Con EXPO_NO_DOTENV=1 (p. ej. en Docker) Expo no carga .env; lo leemos aquí para extra.geoapifyApiKey.
require('dotenv').config({ path: path.join(__dirname, '.env') });

const appJson = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'app.json'), 'utf8')
);

const geoapifyKey =
  (process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY || '').trim() ||
  (process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || '').trim() ||
  '';

/** Expone la key de Geoapify en extra (Metro no inyecta NEXT_PUBLIC_* como en Next). */
module.exports = {
  expo: {
    ...appJson.expo,
    extra: {
      ...(appJson.expo?.extra || {}),
      geoapifyApiKey: geoapifyKey,
    },
  },
};
