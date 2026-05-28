# Docker - DeliveryPool Mobile

## 🚀 Inicio Rápido

### Construir y ejecutar con Docker Compose

```bash
cd mobile
docker-compose up --build
```

### Ejecutar solo con Docker

```bash
cd mobile
docker build -t deliverypool-mobile .
docker run -p 8081:8081 -p 19000:19000 -p 19001:19001 deliverypool-mobile
```

## 📱 Conectarse desde el Teléfono (iOS o Android)

### Paso 1: Instalar Expo Go

Instala **Expo Go** en tu teléfono.

### Paso 2: Iniciar el Contenedor

Ejecuta el contenedor:

```bash
docker-compose up --build
```

Espera a que aparezca el mensaje "Tunnel ready" o "Metro waiting on...". Verás un **código QR** en la terminal.

### Paso 3: Conectarse desde tu Teléfono

Tienes dos formas de conectarte:

#### Método 1: Escanear el Código QR (Recomendado)

**Para Android:**
1. Abre la app **Expo Go**
2. Toca el botón **"Scan QR code"** (Escanear código QR)
3. Apunta la cámara al código QR que aparece en la terminal
4. La app se conectará automáticamente

**Para iOS:**
1. Abre la app **Cámara** del iPhone
2. Apunta al código QR que aparece en la terminal
3. Toca la notificación que aparece en la parte superior
4. Se abrirá Expo Go y se conectará automáticamente

#### Método 2: Ingresar URL Manualmente

Si no puedes escanear el QR:

1. **Obtén la URL** de los logs del contenedor:
   ```bash
   docker logs deliverypool-mobile | grep "exp://"
   ```
   
   Busca una línea que contenga una URL como:
   - `exp://exp.host/@usuario/proyecto` (modo tunnel)
   - `exp://192.168.x.x:8081` (modo LAN)

2. **En Expo Go:**
   - Toca **"Enter URL manually"** (Ingresar URL manualmente)
   - Pega la URL que copiaste
   - Toca **"Connect"** (Conectar)

### Modos de Conexión

#### Modo Tunnel (Por defecto)
- ✅ Funciona desde cualquier red (no necesitas estar en la misma WiFi)
- ✅ Más fácil de usar
- ⚠️ Puede ser un poco más lento

#### Modo LAN (Más rápido)
Para usar modo LAN, edita `docker-compose.yml` línea 24:
```yaml
- EXPO_MODE=lan
```

Luego reconstruye:
```bash
docker-compose down
docker-compose up --build
```

**Ventajas del modo LAN:**
- ✅ Más rápido
- ✅ Mejor rendimiento
- ⚠️ Requiere que tu teléfono y computadora estén en la misma red WiFi

## 🔧 Solución de Problemas

### El QR no aparece en los logs
- Ejecuta `docker logs deliverypool-mobile` para ver todos los logs
- Busca líneas que contengan "exp://" para obtener la URL manualmente
- Verifica que el contenedor esté ejecutándose: `docker ps`

### "Unknown error" / "The internet connection appears to be offline"

Suele pasar al abrir **`exp://192.168.x.x:8081`** cuando Metro no es alcanzable:

1. **Si usás Docker con modo tunnel (por defecto)**  
   No ingreses la URL LAN a mano. Esperá **"Tunnel ready"** en los logs y escaneá **ese** QR (URL tipo `exp://…exp.direct…` o `exp.host`).

2. **Si querés LAN (`exp://192.168.1.59:8081`)**  
   - Teléfono y Mac en la **misma Wi‑Fi** (no datos móviles ni invitados).  
   - En `.env` del host o `mobile/.env`:
     ```bash
     EXPO_PACKAGER_HOSTNAME=192.168.1.59   # ipconfig getifaddr en0
     EXPO_MODE=lan
     EXPO_PUBLIC_API_URL=http://192.168.1.59:8080
     ```
   - Reconstruí: `docker compose down && docker compose up --build`  
   - **No** uses `REACT_NATIVE_PACKAGER_HOSTNAME=0.0.0.0` (el teléfono no puede conectar).

3. **Firewall macOS**: permití conexiones entrantes a **Node/Docker** en el puerto **8081**.

4. **Alternativa sin Docker** (suele ser lo más simple en LAN):
   ```bash
   cd mobile && npm install && npx expo start --lan
   ```

### No puedo conectarme desde el teléfono
- **Modo Tunnel**: Debería funcionar desde cualquier red. Verifica que veas "Tunnel ready" en los logs
- **Modo LAN**: Asegúrate de que tu teléfono y computadora estén en la misma red WiFi
- Si usas modo LAN, verifica la IP en los logs y prueba hacer ping desde tu teléfono
- Intenta usar el método de "Enter URL manually" en Expo Go en lugar del QR

### La app no carga o hay errores
- Verifica que el contenedor esté ejecutándose: `docker ps`
- Revisa los logs para errores: `docker logs deliverypool-mobile`
- Asegúrate de tener una conexión a internet estable (especialmente en modo tunnel)

### Error de dependencias
- Reconstruye la imagen: `docker-compose build --no-cache`
- Verifica que `package.json` tenga todas las dependencias necesarias

## 📝 Notas

- El modo `--lan` es más rápido pero requiere que ambos dispositivos estén en la misma red
- El modo `--tunnel` funciona desde cualquier red pero puede ser más lento
- Los cambios en el código se reflejan automáticamente gracias a Hot Reload

