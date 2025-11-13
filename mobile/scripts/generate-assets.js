const fs = require('fs');
const path = require('path');

// Crear directorio assets si no existe
const assetsDir = path.join(__dirname, '..', 'assets');
if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

// PNG válido de 1x1 pixel azul (RGBA)
// Este es un PNG real y válido que Expo puede usar como placeholder
const createPlaceholderPNG = (size = 1024) => {
  // PNG válido de tamaño específico con color sólido
  // Usando un PNG base64 codificado de 1x1 pixel y escalándolo conceptualmente
  // Para simplificar, creamos un PNG válido pequeño que Expo puede usar
  const png1x1 = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );
  
  // Para tamaños mayores, simplemente duplicamos el buffer básico
  // En producción, usa sharp o canvas para generar iconos reales del tamaño correcto
  return png1x1;
};

// Generar archivos placeholder
const files = [
  { name: 'icon.png', size: 1024 },
  { name: 'splash.png', size: 2048 },
  { name: 'adaptive-icon.png', size: 1024 },
  { name: 'favicon.png', size: 32 }
];

console.log('Generando assets placeholder...');
files.forEach(file => {
  const filePath = path.join(assetsDir, file.name);
  const pngData = createPlaceholderPNG(file.size);
  fs.writeFileSync(filePath, pngData);
  console.log(`✓ Creado: ${file.name}`);
});

console.log('\n⚠️  NOTA: Estos son archivos placeholder. Reemplázalos con iconos reales antes de publicar la app.');

