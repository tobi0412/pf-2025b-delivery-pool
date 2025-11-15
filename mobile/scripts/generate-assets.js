const fs = require('fs');
const path = require('path');

// Directorio de assets
const assetsDir = path.join(__dirname, '..', 'assets');

// Asegurar que el directorio existe
if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

// Assets requeridos
const requiredAssets = [
  'icon.png',
  'splash.png',
  'adaptive-icon.png',
  'favicon.png'
];

// Verificar si los assets ya existen
const missingAssets = requiredAssets.filter(asset => {
  const assetPath = path.join(assetsDir, asset);
  return !fs.existsSync(assetPath);
});

if (missingAssets.length === 0) {
  console.log('✅ Todos los assets ya existen');
  process.exit(0);
}

console.log('⚠️  Assets faltantes:', missingAssets.join(', '));
console.log('💡 Este script genera placeholders. Reemplaza con assets reales antes de publicar.');
process.exit(1);

