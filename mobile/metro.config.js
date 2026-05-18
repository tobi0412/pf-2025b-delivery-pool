// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Escuchar en todas las interfaces (LAN); si solo localhost, el teléfono no conecta.
config.server = {
  ...config.server,
  host: '0.0.0.0',
};

module.exports = config;

