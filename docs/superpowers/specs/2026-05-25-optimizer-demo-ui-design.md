# Demo UI: comparación optimizador vs baselines (Streamlit)

**Fecha:** 2026-05-25  
**Estado:** Aprobado (brainstorming)  
**Alcance:** `tools/optimizer-demo/` — UI Python standalone, REST-only, sin Supabase

## Problema

El optimizador real (`local`: greedy + matching por costo mínimo + refill + anti-starvation) vive en Java bajo `api/.../planning/**` y **no puede modificarse**. Se necesita una demo que compare visualmente su comportamiento contra baselines (`fifo` en backend, `random` en Python) sobre **el mismo escenario**, para presentación del proyecto final y validación cualitativa.

## Restricciones no negociables

| Restricción | Detalle |
|-------------|---------|
| Zona congelada | `api/src/main/java/ar/edu/itba/backend/planning/**` y tests del paquete: solo ejecutar, no editar algoritmo |
| Cero Supabase | Sin `supabase-py`, JWT Supabase, Realtime, web Next.js ni mobile |
| Sin `.env` raíz | El agente **no** lee/crea/edita `.env` del repo; documentación manual para el usuario |
| Integración planning | Solo `POST /api/pools/{id}/planning/run` y `GET .../planning/metrics` (y diagnostics/map-context/orders/riders) |
| Provider global | `PLANNING_OPTIMIZER_PROVIDER` es por instancia; `local` y `fifo` requieren reinicio del backend entre corridas |

## Decisiones de producto (brainstorming)

| Tema | Elección |
|------|----------|
| Flujo | **A** — wizard guiado con reset de escenario entre corridas |
| Escenarios | **C** — presets YAML + generador custom (sliders) |
| Reset entre corridas | **A** — solo REST: cancelar pedidos + recrear desde snapshot |
| Baseline `random` | **B** — cupo + geofence + radio operativo + cash limit (sin routing/refill) |
| Estructura código | **Enfoque 2** — paquete modular en `tools/optimizer-demo/` |

## Arquitectura

```text
┌─────────────────────────────────────────────────────────────┐
│  Streamlit (tools/optimizer-demo/app.py)                    │
│  Wizard → seed → run local → [usuario reinicia .env] →      │
│           reset REST → run fifo → random (Python) → compare │
└──────────────┬──────────────────────────────┬───────────────┘
               │ REST (httpx)                 │ session_state + runs/
               ▼                              ▼
┌──────────────────────────┐    ┌────────────────────────────┐
│ Spring Boot :8080        │    │ Snapshot JSON inmutable    │
│ PLANNING_OPTIMIZER_      │    │ Resultados por estrategia  │
│   PROVIDER=local|fifo    │    └────────────────────────────┘
└──────────────┬───────────┘
               ▼
        PostgreSQL local (Docker o instalado)
```

### Estrategias comparadas

| ID | Origen | Config backend | `optimizer_used` esperado |
|----|--------|----------------|----------------------------|
| `local` | Backend real | `PLANNING_OPTIMIZER_PROVIDER=local` | `local-matching` |
| `fifo` | Backend baseline | `PLANNING_OPTIMIZER_PROVIDER=fifo` | `fifo` |
| `random` | Python puro | N/A (no llama `planning/run`) | — |

## Wizard (5 pasos)

### Paso 0 — Setup

- Selector: preset (`caba-small`, `caba-medium`, `caba-starvation`) o **custom** (sliders: cantidad pedidos, riders, dispersión km, semilla).
- Botón **Seed escenario**: crea o reutiliza pool vía REST (ver § Seed).
- Muestra `GET /api/pools/{id}/planning/diagnostics` (riders plannable, hints).

### Paso 1 — Snapshot

- Captura JSON inmutable: pool, businesses, riders (GPS, cash, carga activa), pedidos READY (coords, amount, payment, `creation_date`).
- `snapshot_id` = hash del contenido + timestamp.
- Base para `random` y para reset posterior; **no** depende de métricas en memoria del backend.

### Paso 2 — Corrida `local`

- Banner fijo: configurar `PLANNING_OPTIMIZER_PROVIDER=local` y **reiniciar backend**.
- `POST /api/pools/{id}/planning/run` → `GET .../planning/metrics` + `GET /api/orders` (ASSIGNED).
- Validar `optimizer_used == local-matching`; si no, error explícito.
- Persistir en `session_state` y opcionalmente `runs/{snapshot_id}-local.json`.

### Paso 3 — Corrida `fifo`

- Ejecutar **reset REST** (§ Reset).
- Banner: `PLANNING_OPTIMIZER_PROVIDER=fifo` + reinicio backend.
- Mismo `pool_id`; pedidos nuevos con mismas coords del snapshot.
- Run + métricas + orders; validar `optimizer_used == fifo`.
- Persistir resultado `fifo`.

### Paso 4 — `random` (Python)

- Ejecutar sobre **snapshot del paso 1** (sin mutar DB).
- No invoca `planning/run`.
- Persistir asignaciones + métricas calculadas en Python.

### Paso 5 — Comparar

`st.tabs(["Mapas", "Tabla", "Métricas"])` con tres columnas: local | fifo | random.

## Seed REST (primer uso)

Orden de llamadas (con `APP_SECURITY_REQUIRE_AUTH=false`):

1. `POST /api/businesses` — comercios con lat/lon (CABA: `-34.6037`, `-58.3816` ± offset).
2. `POST /api/pools` — `admin_business_id`, `operation_radius_meters` (ej. 50000).
3. `POST /api/pools/{id}/riders/{riderId}` — riders con GPS fresco.
4. `POST /api/pools/{poolId}/shift-slots` + `POST .../shift-reservations` + `POST /api/shift-reservations/{id}/check-in`.
5. `POST /api/orders` — destino con coords; `POST .../mark-ready` o status READY en create.
6. `PATCH /api/riders/{id}/location` — actualizar GPS si hace falta.

Reutilizar `pool_id` en `st.session_state` en corridas sucesivas del mismo usuario.

## Reset REST (entre `local` y `fifo`)

Sin endpoint nuevo en backend:

1. Listar pedidos del pool (vía `businessId` de negocios del pool o filtro global + pool en DTO).
2. Para cada pedido en `READY`, `ASSIGNED`, `IN_TRAVEL`: `PATCH /api/orders/{id}/status` → `CANCELLED` (transición permitida desde `ASSIGNED`).
3. Recrear pedidos desde snapshot: mismas coords, amounts, `payment_method`, `creation_date` simulada (offset relativo al `now` del seed).
4. Verificar diagnostics: `ready_orders` == esperado, `can_assign == true`.

## Presets de escenario

| Archivo | Pedidos | Riders | Propósito |
|---------|---------|--------|-----------|
| `scenarios/caba-small.yaml` | 8 | 3 | Demo rápida PF |
| `scenarios/caba-medium.yaml` | 15 | 4 | Batch moderado |
| `scenarios/caba-starvation.yaml` | 20 | 2 | Contraste local vs fifo (anti-starvation) |

Cada preset define: offsets lat/lon, distribución CASH/CARD, edades de pedidos (para wait metrics), `max_active_orders_per_rider` (default 2).

## Baseline `random` (Python)

Replica reglas duras de `PlanningPairEligibilityChecker` (sin routing ni refill):

| Regla | Implementación |
|-------|----------------|
| Cupo | `active_load[rider] < max_active_orders_per_rider` |
| `operation_radius` | `distance(rider_gps, pickup) <= pool.operation_radius_meters` |
| `geofence_pickup` | pickup dentro del disco centro del pool |
| `geofence_destination` | destino dentro del mismo disco |
| `cash_limit` | Si `payment_method == CASH`: `current_cash + amount <= rider.cash_limit` |

**Grace settlement:** no replicar `settlement_due_wrong_pickup` en v1; documentar en README como limitación de la demo.

**Algoritmo:**

1. Ordenar pedidos por `creation_date` ascendente.
2. Por cada pedido, elegir rider **uniforme** entre elegibles; incrementar carga.
3. Si no hay elegibles → pedido sin asignar.

**Semilla:** `random.seed` configurable en UI para reproducibilidad.

## Métricas

### Comparables (3 columnas)

| Métrica | local/fifo | random |
|---------|------------|--------|
| `assign_count` | `assign_persisted` de metrics + orders | conteo asignaciones Python |
| `unassigned_count` | `ready_total - assign_persisted` (aprox.) | pedidos sin rider |
| `total_haversine_km` | calculado en Python post-run desde orders | calculado en asignación |
| `max_rider_load` | desde orders | desde asignación |
| `mean_wait_minutes` | desde orders `creation_date` | desde snapshot |

### Solo backend (panel secundario)

De `PlanningRunReportDTO`: `routing_calls_used`, `pending_wait_p50_minutes`, `pending_wait_p95_minutes`, `matrix_infeasible_reasons`, `assign_failure_reasons`, `fell_back_to_local_greedy`, `batch_size`.

## Visualización

### Tab Mapas

- Librería: **pydeck** (preferida) o folium fallback.
- Capas: centro pool, locales (pickup), destinos, riders, líneas order→rider.
- Colores: local=verde, fifo=azul, random=gris/naranja.

### Tab Tabla

Columnas: `order_id`, comercio, rider, distancia haversine km, estado.

### Tab Métricas

Tabla comparativa + barras (`assign_count`, `total_km`, `mean_wait`).

## Estructura de archivos

```text
tools/optimizer-demo/
├── README.md
├── .env.example              # API_BASE_URL=http://localhost:8080
├── requirements.txt
├── app.py
├── api_client.py
├── scenario_seed.py
├── scenario_reset.py
├── snapshot.py
├── metrics.py
├── viz_maps.py
├── baselines/
│   ├── eligibility.py
│   └── random_assigner.py
├── scenarios/
│   ├── caba-small.yaml
│   ├── caba-medium.yaml
│   └── caba-starvation.yaml
├── tests/
│   ├── test_eligibility.py
│   └── test_random_assigner.py
└── runs/                     # .gitignore
```

## APIs utilizadas

| Método | Path | Uso |
|--------|------|-----|
| POST | `/api/pools/{id}/planning/run` | local, fifo |
| GET | `/api/pools/{id}/planning/metrics` | reporte post-run |
| GET | `/api/pools/{id}/planning/diagnostics` | preflight |
| GET | `/api/pools/{id}/map-context` | pins mapa |
| GET | `/api/pools/{id}` | centro, radio |
| GET | `/api/orders` | asignaciones, tabla |
| GET | `/api/riders/on-shift` | posiciones riders |
| POST/PATCH | orders, pools, businesses, shifts | seed y reset |

## Configuración manual del `.env` (raíz del repo)

El agente de implementación **no** toca este archivo. El usuario copia en `.env` de la raíz:

```env
# --- Demo local optimizador (sin Supabase) ---
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/deliverypool
SPRING_DATASOURCE_USERNAME=postgres
SPRING_DATASOURCE_PASSWORD=postgres
SPRING_JPA_HIBERNATE_DDL_AUTO=create
SPRING_SQL_INIT_MODE=always

APP_SECURITY_REQUIRE_AUTH=false

AUTO_ASSIGN_ENABLED=true
PLANNING_OPTIMIZER_PROVIDER=local
PLANNING_TRAVEL_COST_PROVIDER=local
GEOAPIFY_API_KEY=
```

**Entre paso 2 y 3 del wizard:** cambiar `PLANNING_OPTIMIZER_PROVIDER=fifo` y **reiniciar** el backend. Volver a `local` si se repite la demo.

**UI Python:** copiar `tools/optimizer-demo/.env.example` → `tools/optimizer-demo/.env` con solo `API_BASE_URL=http://localhost:8080`.

## Verificación

| Check | Comando / acción |
|-------|------------------|
| Tests Java planning | `./mvnw -pl api test -Dtest="ar.edu.itba.backend.planning.*"` (sin modificar) |
| Tests Python | `pytest tools/optimizer-demo/tests/` |
| Demo manual | Backend + Postgres + `streamlit run tools/optimizer-demo/app.py` |
| Provider correcto | UI valida `optimizer_used` tras cada run |

## Fuera de alcance

- Modificar optimizador Java o contratos internos de planning.
- Supabase, auth JWT, web/mobile.
- Endpoint demo de reset en backend (v1 usa solo REST).
- Baseline `geoapify` como columna principal.
- Replicar `PlanningBatchRanker`, refill o routing en Python.
- Historial de métricas en backend (solo última corrida en memoria).

## Referencias

- `documentacion/optimizador.md` (§12 algoritmo, §13 métricas)
- `PlanningPairEligibilityChecker.java`, `FifoPickupDeliveryOptimizer.java`
- `PlanningIntegrationFixture.java` (patrón de coords CABA)
- `.env.example` (variables planning; demo usa bloque local sin Supabase)
