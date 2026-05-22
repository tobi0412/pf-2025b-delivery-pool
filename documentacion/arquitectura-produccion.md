# Arquitectura de producción y escalado

Documento de referencia para el despliegue en AWS, el escalado horizontal del backend y la evolución opcional con ElastiCache (Redis).

Complementa `SPEC.md` §2–3 y §14, `README.md` y la carpeta `infra/`.

---

## 1. Arquitectura actual (1 instancia backend)

### 1.1 Diagrama

```mermaid
flowchart TB
    subgraph clients["Clientes"]
        WEB["Panel web · Next.js 16"]
        MOB["App móvil · Expo 54"]
    end

    subgraph aws["AWS (Terraform — infra/)"]
        ALB["Application Load Balancer<br/>HTTP :80 · /health"]
        ECR["ECR · deliverypool-backend"]
        ECS["ECS Fargate · 1 tarea<br/>Spring Boot 3.5 / Java 21<br/>256 CPU · 512 MB"]
        CW["CloudWatch Logs"]
        ALB --> ECS
        ECR -.-> ECS
        ECS --> CW
    end

    subgraph supabase["Supabase (gestionado manualmente)"]
        PG["PostgreSQL"]
        AUTH["Auth · JWT"]
        RT["Realtime · postgres_changes"]
        PG --> RT
    end

    subgraph external["Servicios externos"]
        GEO["Geoapify<br/>geocoding · routing · route planner"]
        EXPO["Expo Push · opcional"]
        SMTP["SMTP · opcional"]
    end

    WEB -->|"REST /api/** + Bearer JWT"| ALB
    MOB -->|"REST /api/** + Bearer JWT"| ALB
    WEB --> AUTH
    MOB --> AUTH
    WEB --> RT
    MOB --> RT

    ECS -->|"JDBC sslmode=require"| PG
    ECS --> GEO
    ECS --> EXPO
    ECS --> SMTP

    WEB -.-> GEO
    MOB -.-> GEO
```

### 1.2 Componentes

| Capa | Tecnología | Notas |
|------|------------|-------|
| Entrada HTTP | ALB público `:80` | Health check en `/health` (`infra/alb.tf`) |
| API | 1 tarea ECS Fargate | `desired_count = 1` (`infra/ecs.tf`) |
| Imagen | ECR `:latest` | Build desde `api/Dockerfile` |
| Red AWS | VPC default, subnets públicas, IP pública en la tarea | Sin NAT ni subnets privadas |
| Base de datos | Supabase PostgreSQL | JDBC vía pooler; `ddl-auto=validate` en prod; migraciones SQL V002+ vía `SchemaMigrationRunner` al arrancar (`app.db.schema-migrations.enabled=true`) |
| Auth | Supabase Auth + JWT en Spring Security | API stateless (`SessionCreationPolicy.STATELESS`) |
| Realtime | Supabase Realtime | Solo lectura en clientes; escrituras vía API |
| Web / mobile | Despliegue aparte del repo | Apuntan `NEXT_PUBLIC_API_URL` / `EXPO_PUBLIC_API_URL` al DNS del ALB |
| Mapas / planning | Geoapify (backend + claves públicas opcionales en front) | Ver `optimizador.md` |

### 1.3 Flujos de datos

**Comandos (escritura):**

```text
Cliente → POST/PATCH /api/** → ALB → ECS → validación JWT + reglas de negocio → PostgreSQL
```

**Realtime (lectura en vivo):**

```text
ECS persiste en PostgreSQL → Supabase Realtime → clientes suscriptos (web/mobile)
```

Ver `realtime.md` para tablas y canales.

### 1.4 Coordinación interna (single-instance)

Con **una sola JVM**, la coordinación es **in-memory**:

| Componente | Archivo | Rol |
|------------|---------|-----|
| Lock por pool | `PoolAssignmentLock` | Una corrida de planning por `poolId` a la vez |
| Trigger planning | `PoolPlanningTriggerListener` | Tras commit, llama directo a `assignForPool` |
| Métricas planning | `PlanningMetricsService` | Última corrida por pool en memoria |
| Caché matriz de costos | `PlanningReducedCostMatrix` | `HashMap` local por corrida |
| Jobs periódicos | 5 clases en `scheduling/*` | `@Scheduled` sin coordinación externa |

**Schedulers actuales:**

- `PoolPlanningBackupScheduler` — geocode retry, reassign stale, backup de auto-asignación
- `OrderReadyPromotionScheduler` — promoción PENDING → READY
- `LiquidationPeriodScheduler` — cierre semanal de liquidaciones
- `ShiftNoShowScheduler` — detección de no-show en turnos
- `ShiftCheckInReminderScheduler` — recordatorio de check-in

### 1.5 Limitaciones conocidas del MVP

- HTTP sin TLS en el ALB (solo puerto 80).
- Una sola tarea ECS; sin auto-scaling.
- Locks in-memory **no sobreviven** a otra instancia ni a reinicios (se recrean en JVM).
- STOMP/WebSocket del backend **deprecado**; Realtime vía Supabase.

### 1.6 Desarrollo local

| Entorno | Backend | BD | Coordinación |
|---------|---------|-----|--------------|
| Local | `api/docker-compose.yml` (1 contenedor) | Supabase remoto (`.env`) | In-memory (igual que prod actual) |
| Tests integración | `@SpringBootTest` + perfil `test` | H2 en memoria | In-memory |

---

## 2. Arquitectura con N instancias backend

Objetivo: **varias tareas ECS idénticas** detrás del ALB (round-robin), compartiendo Supabase como fuente de verdad.

### 2.1 Diagrama

```mermaid
flowchart TB
    subgraph clients["Clientes"]
        WEB["Web"]
        MOB["Mobile"]
    end

    ALB["ALB · round-robin"]

    subgraph ecs["ECS Fargate · desired_count = N"]
        ECS1["Task 1"]
        ECS2["Task 2"]
        ECSN["Task N"]
    end

    subgraph supabase["Supabase"]
        PG["PostgreSQL<br/>datos + advisory locks + ShedLock"]
        AUTH["Auth"]
        RT["Realtime"]
    end

    GEO["Geoapify"]

    WEB --> ALB
    MOB --> ALB
    ALB --> ECS1
    ALB --> ECS2
    ALB --> ECSN

    ECS1 --> PG
    ECS2 --> PG
    ECSN --> PG

    ECS1 --> GEO
    ECS2 --> GEO
    ECSN --> GEO

    WEB --> RT
    MOB --> RT
    WEB --> AUTH
    MOB --> AUTH
```

### 2.2 Qué sigue funcionando sin cambios

- REST stateless con JWT — cualquier instancia puede atender requests.
- Supabase Realtime — independiente del número de instancias backend.
- Persistencia JPA en PostgreSQL.
- ALB + health check en `/health`.

### 2.3 Qué **deja de ser válido** con N instancias (sin cambios de código)

| Problema | Causa |
|----------|-------|
| Dos planificaciones simultáneas del mismo pool | `PoolAssignmentLock` es local a cada JVM |
| Jobs duplicados (liquidación, no-show, etc.) | Cada instancia ejecuta todos los `@Scheduled` |
| Eventos de planning perdidos bajo try-lock | Si otra instancia planifica, el evento se salta hasta el backup scheduler |
| Posible doble asignación en carrera | Sin lock distribuido ni `FOR UPDATE` en `assignRider` |

### 2.4 Diseño recomendado (Postgres, sin Redis)

Coordinación centralizada en **Supabase PostgreSQL**:

| Necesidad | Solución |
|-----------|----------|
| Exclusividad planning por pool | `pg_try_advisory_lock(poolId)` — no bloqueante; si el lock está tomado, skip |
| Jobs `@Scheduled` | **ShedLock** + tabla JDBC `shedlock` en Postgres |
| Eventos perdidos tras skip | `PoolPlanningBackupScheduler` como red de seguridad (~60 s) |
| Idempotencia asignación | Validar en `assignRider` que el pedido siga `READY` y sin rider; opcional `SELECT FOR UPDATE` |

**Flujo de planning multi-instancia:**

```text
PoolPlanningTriggerEvent
  → assignForPool(poolId)  (inmediato, tras commit)
      → pg_try_advisory_lock(poolId)
          ├─ OK  → optimizador → assignRider → unlock
          └─ FAIL → skip (backup scheduler reintenta)
```

### 2.5 Infraestructura AWS objetivo

| Parámetro | Valor sugerido |
|-----------|----------------|
| `desired_count` | 2 mínimo; 3–4 con auto-scaling |
| Session stickiness ALB | No (API stateless) |
| CPU / memoria task | Subir si planning es pesado (ej. 512 → 1024 MB) |
| Auto Scaling ECS | Por CPU; min 2, max 4 |
| ElastiCache | No requerido en esta etapa |

---

## 3. Arquitectura con ElastiCache (Redis)

Evolución **opcional** cuando se necesite caché compartida entre instancias (Geoapify) o locks con latencia muy baja. **No reemplaza** Supabase ni la lógica de negocio en el backend.

### 3.1 Diagrama

```mermaid
flowchart TB
    subgraph clients["Clientes"]
        WEB["Web"]
        MOB["Mobile"]
    end

    ALB["ALB"]

    subgraph ecs["ECS · N tareas"]
        ECS1["Task 1"]
        ECS2["Task 2"]
        ECSN["Task N"]
    end

    subgraph aws_data["AWS datos"]
        EC["ElastiCache Redis<br/>locks · caché Geoapify"]
    end

    subgraph supabase["Supabase"]
        PG["PostgreSQL"]
        AUTH["Auth"]
        RT["Realtime"]
    end

    GEO["Geoapify"]

    WEB --> ALB
    MOB --> ALB
    ALB --> ECS1
    ALB --> ECS2
    ALB --> ECSN

    ECS1 --> EC
    ECS2 --> EC
    ECSN --> EC

    ECS1 --> PG
    ECS2 --> PG
    ECSN --> PG

    ECS1 --> GEO
    ECS2 --> GEO
    ECSN --> GEO

    WEB --> RT
    MOB --> RT
```

### 3.2 Roles de Redis

| Uso | Clave / patrón | TTL |
|-----|----------------|-----|
| Lock por pool | `planning:lock:{poolId}` · `SET key NX EX 120` | ~2 min (según duración planning) |
| Caché geocode | `geocode:{hash(dirección)}` | Horas / días |
| Caché routing | `route:{lat,lon}:{lat,lon}` | Minutos (riders se mueven) |
| Contadores cuota Geoapify | `geoapify:quota:{yyyyMMddHH}` | 1 h |

ShedLock **puede seguir en Postgres** aunque exista Redis; no es obligatorio migrarlo.

### 3.3 Infraestructura AWS adicional

Recursos Terraform nuevos (no existen hoy en `infra/`):

- `aws_elasticache_subnet_group`
- `aws_security_group` Redis (ingress `:6379` solo desde SG de ECS)
- `aws_elasticache_cluster` o replication group (ej. `cache.t4g.micro`)
- Variables de entorno en ECS: `REDIS_HOST`, `REDIS_PORT`, opcional `REDIS_AUTH_TOKEN`

**Red:** mismo VPC default que ECS; las tareas deben alcanzar el endpoint privado de ElastiCache.

### 3.4 Perfiles y entornos

Diseño recomendado para **no romper local ni tests**:

| Perfil | Lock | Caché | Redis |
|--------|------|-------|-------|
| `test` | In-memory | In-memory / noop | No |
| `dev` / local | In-memory | In-memory / noop | No |
| `dev-redis` (opcional) | Redis local | Redis local | `redis:7-alpine` en compose |
| `prod` | Redis (ElastiCache) | Redis | ElastiCache |

Propiedad sugerida: `app.distributed-lock.provider=in-memory|postgres|redis`.

---

## 4. Cambios requeridos entre arquitecturas

### 4.1 Resumen comparativo

| Aspecto | Actual (1 inst.) | N instancias | N inst. + ElastiCache |
|---------|------------------|--------------|------------------------|
| `desired_count` ECS | 1 | ≥ 2 | ≥ 2 |
| Lock planning | `PoolAssignmentLock` in-memory | Postgres advisory lock | Redis `SET NX` |
| Schedulers | Sin coordinación | ShedLock + tabla JDBC | ShedLock (Postgres) o ShedLock Redis |
| Trigger eventos | Directo tras commit | Directo + try-lock | Directo + try-lock |
| Caché Geoapify | Ninguna persistente | Caffeine local opcional | Redis compartido |
| Terraform | `infra/*` actual | `desired_count`, auto-scaling | + ElastiCache, SG, env vars |
| Tests | H2 + in-memory | H2 + in-memory; test concurrencia aparte | + Testcontainers Redis opcional |
| Costo AWS extra | — | Solo más tareas Fargate | + ~USD 15–40/mes Redis |

### 4.2 Paso 0 → Paso 1: de 1 instancia a N instancias

**Prerrequisito:** no subir `desired_count` sin completar el código de coordinación.

#### Código (obligatorio)

1. **Abstraer el lock de pool**
   - Crear interfaz `DistributedPoolLock` (ej. `tryRunExclusive(poolId, Runnable)`).
   - Implementación `InMemoryDistributedPoolLock` — comportamiento actual (`PoolAssignmentLock`).
   - Implementación `PostgresAdvisoryPoolLock` — `pg_try_advisory_lock` / `pg_advisory_unlock`.
   - Reemplazar uso en `PoolAutoAssignmentService`.

2. **ShedLock en schedulers**
   - Dependencias: `shedlock-spring`, `shedlock-provider-jdbc-template`.
   - Tabla en Supabase:

     ```sql
     CREATE TABLE shedlock (
       name VARCHAR(64) NOT NULL PRIMARY KEY,
       lock_until TIMESTAMP NOT NULL,
       locked_at TIMESTAMP NOT NULL,
       locked_by VARCHAR(255) NOT NULL
     );
     ```

   - Anotar con `@SchedulerLock` cada método `@Scheduled` en:
     - `PoolPlanningBackupScheduler`
     - `OrderReadyPromotionScheduler`
     - `LiquidationPeriodScheduler`
     - `ShiftNoShowScheduler`
     - `ShiftCheckInReminderScheduler`

3. **Defensa en `assignRider`**
   - Rechazar si el pedido ya no está `READY` o ya tiene `rider_id`.
   - Opcional: `SELECT FOR UPDATE` del pedido dentro de la transacción.

4. **Perfil `test`**
   - Mantener `InMemoryDistributedPoolLock` — H2 no soporta `pg_advisory_lock`.
   - Tests de concurrencia multi-instancia: perfil aparte con Testcontainers PostgreSQL o tests manuales en staging.

#### Infraestructura

1. `infra/ecs.tf`: `desired_count = 2` (o variable).
2. Opcional: `aws_appautoscaling_target` + policy por CPU.
3. Verificar que CORS incluya orígenes web de prod.

#### Verificación

- [ ] Dos instancias activas; un solo planning efectivo por pool (logs `planning_assigned` sin duplicados).
- [ ] Liquidación semanal corre una sola vez (ShedLock).
- [ ] `GET /health` OK en ALB con ambas tareas healthy.
- [ ] Realtime sigue reflejando asignaciones en web/mobile.

### 4.3 Paso 1 → Paso 2: de N instancias a N + ElastiCache

**Prerrequisito:** Paso 1 estable en prod; métricas que justifiquen Redis (cuota/latencia Geoapify, o preferencia operativa por locks en memoria).

#### Infraestructura

1. Agregar `infra/elasticache.tf` (subnet group, SG, cluster).
2. Output `redis_primary_endpoint`.
3. Inyectar env vars en task definition ECS.
4. Asegurar conectividad ECS → Redis (misma VPC, reglas SG).

#### Código

1. Dependencia `spring-boot-starter-data-redis`.
2. Implementación `RedisDistributedPoolLock`.
3. (Opcional) `RedisPlanningCache` para geocode/routing.
4. Config por perfil: `prod` → Redis; `test`/`dev` → in-memory.
5. `api/docker-compose.yml`: servicio `redis` bajo profile opcional `redis` para pruebas locales.

#### Verificación

- [ ] Failover: si una tarea muere con lock Redis (TTL), otra puede planificar tras expiración.
- [ ] Cache hit reduce llamadas Geoapify (métrica o logs).
- [ ] Tests CI siguen pasando con perfil `test` sin Redis.
- [ ] Local sin Redis sigue funcionando (perfil default).

### 4.4 Orden de implementación recomendado

```text
1. Interfaz DistributedPoolLock + impl in-memory (refactor sin cambio de behavior)
2. PostgresAdvisoryPoolLock + tests
3. ShedLock + migración SQL
4. Endurecer assignRider
5. Terraform desired_count = 2
6. Validar en staging
7. (Opcional) ElastiCache + Redis impl + caché Geoapify
```

### 4.5 Qué no cambia en ninguna transición

- Supabase como PostgreSQL, Auth y Realtime.
- Backend como único escritor de lógica de negocio (`auth-roles.md`, `realtime.md`).
- Clientes web/mobile (solo URL de API si cambia el ALB).
- Optimizador y reglas en `optimizador.md` / `PoolAutoAssignmentService`.
- Imagen Docker y flujo ECR → ECS.

---

## 5. Referencias

| Recurso | Ubicación |
|---------|-----------|
| Spec arquitectura | `SPEC.md` §2, §3, §11, §14 |
| Terraform | `infra/` |
| Lock actual | `api/.../service/PoolAssignmentLock.java` |
| Trigger planning | `api/.../listener/PoolPlanningTriggerListener.java` |
| Auto-asignación | `api/.../service/PoolAutoAssignmentService.java` |
| Realtime | `documentacion/realtime.md` |
| Optimizador | `documentacion/optimizador.md` |
| Variables entorno | `.env.example`, `infra/terraform.tfvars.example` |

---

*Última actualización: arquitectura actual (1 ECS), escalado N con Postgres locks + ShedLock, evolución opcional ElastiCache.*
