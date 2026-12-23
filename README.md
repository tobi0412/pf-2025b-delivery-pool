# DeliveryPool

DeliveryPool is an ITBA capstone project that lets local businesses share a pool of couriers. Businesses create and track orders in the web dashboard. Couriers use the mobile app to join pools, book shifts, and track cash settlements. Pool administrators manage membership and monitor delivery operations.

## How shared cash works

A courier collects 10,000 for Café A and 2,000 for Bar B, then hands 10,000 to Bar B. Where the money was collected and where it was handed in differ. The [settlement test](api/src/test/java/ar/edu/itba/backend/integration/LiquidationCashBalanceIntegrationTest.java) tracks both sides.

| Business | Collected for it | Confirmed handoff to it | Action |
| --- | ---: | ---: | --- |
| Café A | 10,000 | 0 | Receive 10,000 from the administrator |
| Bar B | 2,000 | 10,000 | Pay 8,000 to the administrator |

The remaining 2,000 is still with the courier. A pending handoff of 5,000 has no effect until confirmed.

![Closed settlement showing Café A and Bar B with a 2,000 difference](docs/cash.png)

The web app labels this example **No cuadra** because the confirmed transfers fall short of the collections. To inspect the same synthetic data, start the web app and open [the local settlement example](http://localhost:3000/e2e/liquidaciones). Choose **Balance de efectivo**. The [browser test](web/e2e/liquidacion-distribucion.spec.ts) exercises this view without a backend or login.

```sh
cd web
npm ci --legacy-peer-deps
npm run dev
```

## What I worked on

I worked on courier maps, settlement calculations, and [concurrent assignment](api/src/main/java/ar/edu/itba/backend/service/PoolAssignmentLock.java). On PostgreSQL, the planner tries to acquire a transaction advisory lock for one pool. A busy pool skips that planning attempt, leaving other pools independent.

Run the following from the repository root with JDK 21 and Maven.

```sh
mvn -f api/pom.xml test -Dtest=PoolAssignmentLockIntegrationTest,LiquidationCashBalanceIntegrationTest,CashSettlementBilateralIntegrationTest
```

The test profile uses H2. The [lock tests](api/src/test/java/ar/edu/itba/backend/service/PoolAssignmentLockIntegrationTest.java) cover local serialization and recovery after a planner fails. Verifying coordination between servers requires PostgreSQL.

## Architecture

```mermaid
flowchart LR
    Web["Next.js operations dashboard"] --> API["Spring Boot REST API"]
    Mobile["Expo courier app"] --> API
    API --> DB["Supabase PostgreSQL"]
    DB --> Realtime["Supabase Realtime"]
    Realtime --> Web
    Realtime --> Mobile
```

The API owns order assignment, status changes, routing, and cash settlement. Assignment strategies include FIFO, local matching, and Geoapify route planning. Supabase provides PostgreSQL, Auth, and Realtime. The clients subscribe to database changes to keep their views current.

| Component | Stack and responsibility |
| --- | --- |
| [API](api/) | Java 21, Spring Boot 3.5, Spring Security, and JPA with Hibernate. Hosts the REST API and delivery rules. |
| [Web dashboard](web/) | Next.js 16, React 19, TypeScript, and Leaflet. Supports business and pool operations. |
| [Courier app](mobile/) | Expo 54, React Native, and TypeScript. Uses device location and Expo push notifications. |
| [Infrastructure](infra/) | Docker and Terraform. The AWS configuration runs the API and web dashboard on ECS Fargate with ECR and an Application Load Balancer. |

## Requisitos

- **Docker** y **Docker Compose** (plugin `docker compose`) para levantar la API.
- **Node.js 20+** y npm para `web/` y `mobile/`.
- Cuenta **Supabase** (proyecto con Postgres) y credenciales de base de datos y API.

---

## Desarrollo local (sin AWS)

No hace falta el Learner Lab ni aplicar Terraform: ignorá `infra/` hasta que quieras desplegar en la nube.

### 1. Variables de entorno

1. En la **raíz del repo**, copiá el ejemplo y completá valores reales de tu proyecto Supabase:

   ```bash
   cp .env.example .env
   ```

   Variables clave del **backend** (se leen desde `../.env` al usar Docker en `api/`):

   - `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` — Supabase → *Settings → Database* (URL JDBC con `sslmode=require`).
   - `SPRING_JPA_HIBERNATE_DDL_AUTO` — suele ser `update` si el esquema ya existe en Supabase.
   - Con `APP_SECURITY_REQUIRE_AUTH=true`, configurá `APP_SECURITY_SUPABASE_URL` para validar JWT de Supabase. `APP_SECURITY_SUPABASE_JWT_SECRET` admite proyectos que usan firma simétrica.

2. **Web**: Next no carga el `.env` de la raíz. Creá `web/.env.local` con al menos:

   - `NEXT_PUBLIC_API_URL=http://localhost:8080`
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - Opcional: `NEXT_PUBLIC_GEOAPIFY_API_KEY`, `NEXT_PUBLIC_GRAPHHOPPER_API_KEY` (mapas / routing en el front).

3. **Mobile**: copiá `mobile/.env.example` a `mobile/.env` y ajustá `EXPO_PUBLIC_*`. En un **teléfono físico**, `EXPO_PUBLIC_API_URL` debe ser la IP de tu PC en la LAN (ej. `http://192.168.0.10:8080`), no `localhost`.

Para despliegue con Terraform hay ejemplo en `infra/terraform.tfvars.example` (opcional). Si querés que el despliegue de Supabase sea **automático**, usá `supabase_provision=true` (ver `infra/README.md`).

### 2. Backend (API)

Desde la carpeta `api/`:

```bash
cd api
docker compose up --build
```

La API queda en `http://localhost:8080`. Healthcheck: `GET http://localhost:8080/health`.

**Notas**

- El `docker-compose` actual **solo** construye y ejecuta el contenedor del backend; la base es la que indiques por JDBC (típicamente Supabase).
- Si cambiás mucho el modelo y querés recrear tablas, coordiná `SPRING_JPA_HIBERNATE_DDL_AUTO` y backups: en Supabase conviene `update` y migraciones conscientes.

Comandos útiles: `docker compose logs -f`, `docker compose down`.

### 3. Frontend web

```bash
cd web
npm install --legacy-peer-deps
npm run dev
```

App en `http://localhost:3000`. El hook `web/hooks/use-delivery-realtime.ts` y `web/lib/supabase/client.ts` conectan Realtime de Supabase cuando las variables públicas están definidas.

**Producción AWS:** `terraform apply` en `infra/` (incluye panel web en ECS) y luego `./infra/scripts/deploy-web.sh` para publicar la imagen Next.js. Ver [`infra/README.md`](infra/README.md).

### 4. App móvil (repartidores)

**Opción A — Node en el host (rápido para desarrollo)**

```bash
cd mobile
npm install
npm start
```

Escanear el QR con **Expo Go** (misma red WiFi que el backend si usás IP local).

**Opción B — Docker** (variables de entorno ya inyectadas en `mobile/docker-compose.yml`)

```bash
cd mobile
docker compose up --build
```

En el compose podés usar `EXPO_MODE=tunnel` o `lan` según necesidad de red.

---

## API REST (prefijos actuales)

Todas bajo el mismo host (`NEXT_PUBLIC_API_URL` / `EXPO_PUBLIC_API_URL`), puerto 8080 por defecto.

| Recurso | Base | Operaciones destacadas |
|---------|------|-------------------------|
| Pedidos | `/api/orders` | `GET` (filtros `status`, `businessId`, `riderId`), `POST`, `GET /pending`, `GET /{id}`, `PATCH /{id}/status`, `POST /{id}/assign/{riderId}` |
| Repartidores | `/api/riders` | `GET`, `GET /available`, `GET /{id}`, `POST`, `PUT /{id}`, `PATCH /{id}/location`, `PATCH /{id}/availability`, `GET /{id}/cash-balance` |
| Comercios | `/api/businesses` | `GET`, `GET /{id}`, `POST`, `PUT /{id}` |
| Pools | `/api/pools` | `GET`, `GET /{id}`, `POST`, `PUT /{id}`, `POST/DELETE /{id}/businesses/{businessId}`, `POST/DELETE /{id}/riders/{riderId}` |
| Pagos | `/api/payments` | `GET` (query `riderId` opcional), `POST /cash-settlement` |
| Sistema | `/`, `/health` | Estado del servicio |

Con autenticación activa, las rutas protegidas requieren un token Bearer emitido por Supabase.

---

## Tiempo real

- **WebSocket (STOMP, deprecado)**: `ws://localhost:8080/ws` — no usar en mobile; web en migración a Supabase Realtime.
- **Supabase Realtime**: suscripciones desde web y mobile (`supabase-realtime` / hooks) para eventos sobre datos sincronizados con Postgres; la **lógica de negocio** sigue en la API Spring.

---

## Estructura del repositorio

```
pf-2025b-delivery-pool/
├── .env.example          # Plantilla raíz (BD + claves públicas compartidas)
├── api/                  # Spring Boot + Dockerfile + docker-compose
├── web/                  # Next.js (usar web/.env.local)
├── mobile/               # Expo (usar mobile/.env)
└── infra/                # Terraform AWS (opcional, no requerido en local)
```

---

## Migraciones de base de datos

- **Migraciones SQL (prod):** con `ddl-auto=validate`, el backend aplica V002+ al arrancar (`SchemaMigrationRunner`, tabla `schema_migrations`). Variable `DB_SCHEMA_MIGRATIONS_ENABLED=true` (default). Ver `api/src/main/resources/db/migration/`.

---

## Mapas y geocodificación

Las claves opcionales `NEXT_PUBLIC_GEOAPIFY_API_KEY` / `EXPO_PUBLIC_GEOAPIFY_API_KEY` y GraphHopper en web se usan para autocompletado y routing en el panel. Sin claves, algunas funciones de mapa pueden estar limitadas o deshabilitadas según el código del front.

---

## Resolución de problemas breve

- **401 en `/api/*`**: configuraste `APP_SECURITY_SUPABASE_JWT_SECRET` y el cliente no envía `Authorization: Bearer <jwt>` válido de Supabase Auth.
- **La app móvil no llega al backend**: comprobá firewall, misma red y `EXPO_PUBLIC_API_URL` con IP LAN, no `localhost`.
- **Errores de conexión a la BD**: revisá URL JDBC (`sslmode=require`), usuario `postgres` y contraseña de Supabase.
