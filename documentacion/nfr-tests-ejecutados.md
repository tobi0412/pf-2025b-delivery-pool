# Validación de performance — tests ejecutados y resultados

**Proyecto:** DeliveryPool — Grupo 04, ITBA, 2025  
**RNF evaluados:** Performance (asignación + ruta, latencia API, throughput)  
**Fecha de ejecución:** 14/06/2026  
**Comando de reproducción:** `./scripts/nfr-benchmark.sh`  
**Reporte numérico autogenerado:** [`nfr-metricas-reporte.md`](./nfr-metricas-reporte.md)  
**Log crudo:** `api/target/nfr-benchmark.log`

---

## 1. Objetivo

Documentar las **pruebas automatizadas de performance** ejecutadas para obtener métricas cuantitativas utilizables en el informe: **latencia de API**, **tiempo de respuesta del algoritmo de planificación** y **requests por segundo (RPS)**.

Estas mediciones complementan los requisitos no funcionales declarados en el informe:

| RNF Performance (informe) | Umbral declarado | Métrica proxy en estos tests |
|---------------------------|------------------|------------------------------|
| Asignación de repartidor y cálculo de ruta | < 3 s en el p95 | Tiempo de `assignForPool` (E2E) y del optimizador (núcleo) |
| Latencia API | referencia operativa | p50 / p95 de `GET /health` |
| Capacidad / throughput | referencia operativa | RPS concurrente sobre `GET /health` |

---

## 2. Metodología general

| Aspecto | Criterio adoptado |
|---------|-------------------|
| **Herramienta** | JUnit 5 (tests dedicados en `api/src/test/.../nfr/`) |
| **Medición de tiempo** | `System.nanoTime()` → milisegundos con precisión decimal |
| **Estadísticas** | Promedio, p50, p95, p99 y máximo sobre muestras repetidas |
| **Warm-up** | Iteraciones descartadas antes de medir (5–15 según test) para estabilizar JVM |
| **Criterio de éxito del test** | El test **no falla por umbrales de performance**; verifica corrección funcional y **reporta** métricas en stdout (`NFR_METRIC`) |
| **Agregación** | El script `scripts/nfr-benchmark.sh` ejecuta los tres tests y genera el markdown de resultados |

---

## 3. Entorno de prueba

| Parámetro | Valor |
|-----------|-------|
| **SO** | Linux |
| **JDK** | 21 (Eclipse Temurin en CI; OpenJDK 21 en dev) |
| **Perfil Spring** | `test` (`application-test.properties`) |
| **Base de datos** | H2 en memoria (modo PostgreSQL) |
| **Optimizador** | `local` (sin Geoapify ni routing externo) |
| **Estimador de distancia** | Haversine in-process |
| **Auth en tests** | Desactivada (`app.security.require-auth=false`) |
| **Servidor HTTP** | Tomcat embebido con puerto aleatorio (`RANDOM_PORT`) — solo test de API |

**Limitación explícita:** las mediciones se obtuvieron en **entorno de desarrollo/integración**, no en el despliegue AWS ECS productivo. Los números de API y RPS reflejan el stack Spring Boot + H2 local; para staging/producción puede repetirse el script con `API_BASE_URL=https://...`.

---

## 4. Tests ejecutados

### 4.1 `NfrPlanningBenchmarkTest` — Tiempo del algoritmo (núcleo)

| Campo | Detalle |
|-------|---------|
| **Clase** | `api/src/test/java/ar/edu/itba/backend/planning/NfrPlanningBenchmarkTest.java` |
| **Tipo** | Unitario / in-process (sin Spring context completo) |
| **Qué mide** | Tiempo de CPU del **optimizador de planificación** en aislamiento |
| **Componentes** | `PlanningBatchRanker` (pre-selección de lote) y `LocalGreedyPickupDeliveryOptimizer` (matching greedy completo) |
| **RNF relacionado** | *“Asignación y cálculo de ruta < 3 s p95”* — capa algorítmica |

**Condiciones de prueba**

- Pedidos y riders sintéticos en grilla geográfica (CABA, coords `-34.6 / -58.38`).
- Batch máximo de planificación: 25 propuestas; ventana de fairness: 5.
- **Warm-up:** 5 iteraciones por escenario.
- **Muestras:** 40 iteraciones medidas por escenario.
- **Sin red:** no hay HTTP, PostgreSQL real ni llamadas a Geoapify.
- **Sin persistencia:** métricas de planning mockeadas.

**Escenarios**

| ID escenario | Componente | Pedidos (`READY`) | Riders en turno |
|--------------|------------|-------------------|-------------------|
| `rank_50` | Batch ranker | 50 | 10 |
| `rank_200` | Batch ranker | 200 | 25 |
| `rank_500` | Batch ranker | 500 | 40 |
| `greedy_100` | Greedy completo | 100 | 10 |
| `greedy_300` | Greedy completo | 300 | 25 |
| `greedy_500` | Greedy completo | 500 | 40 |

**Qué se registra por escenario:** count, avg, p50, p95, p99, max (ms).

---

### 4.2 `NfrPlanningAssignmentBenchmarkTest` — Asignación end-to-end

| Campo | Detalle |
|-------|---------|
| **Clase** | `api/src/test/java/ar/edu/itba/backend/integration/nfr/NfrPlanningAssignmentBenchmarkTest.java` |
| **Tipo** | Integración (`@SpringBootTest`, contexto completo) |
| **Qué mide** | Tiempo de **`PoolAutoAssignmentService.assignForPool`**: lectura de pedidos/riders en BD, ejecución del optimizador, persistencia del estado `ASSIGNED` |
| **RNF relacionado** | *“Asignación y cálculo de ruta < 3 s p95”* — camino completo de negocio |

**Condiciones de prueba**

- Fixture `PlanningIntegrationFixture`: pool + comercio + rider con check-in + pedido `READY`.
- Cada corrida crea un **pool nuevo** (datos aislados).
- Transacciones con `TransactionTemplate` + `entityManager.clear()` entre corridas.
- **Warm-up:** 3 asignaciones descartadas.
- Optimizador y travel cost: proveedor `local` (perfil test).

**Escenarios**

| ID escenario | Descripción | Repeticiones |
|--------------|-------------|--------------|
| `assign_single_order` | 1 pedido READY, 1 rider | 25 medidas |
| `assign_high_volume` | 100 pedidos READY, 1 rider | 1 medida |

**Verificación funcional:** tras cada corrida de un pedido, se asserta `OrderStatus.ASSIGNED`.

---

### 4.3 `NfrApiHttpBenchmarkTest` — Latencia API y RPS

| Campo | Detalle |
|-------|---------|
| **Clase** | `api/src/test/java/ar/edu/itba/backend/integration/nfr/NfrApiHttpBenchmarkTest.java` |
| **Tipo** | Integración HTTP (`RANDOM_PORT` + `TestRestTemplate`) |
| **Qué mide** | Latencia de **`GET /health`** y throughput bajo concurrencia |
| **RNF relacionado** | Latencia API y capacidad (RPS) como referencia operativa |

**Condiciones de prueba**

- Endpoint: `/health` (público, sin autenticación).
- **Warm-up:** 15 requests secuenciales.
- **Latencia secuencial:** 100 requests, un hilo, tiempo request-response completo.
- **RPS concurrente:** 200 requests totales, **10 workers** en pool fijo; RPS = requests exitosos / tiempo de pared.
- Stack completo: Tomcat embebido, Spring MVC, filtros, H2 conectada.

**Qué se registra**

- Modo secuencial: avg, p50, p95, p99, max.
- Modo concurrente: RPS, éxitos/fallos, latencia bajo carga (avg, p50, p95, p99, max).

---

## 5. Resultados obtenidos

> Fuente: ejecución del 14/06/2026 en entorno de desarrollo local. Regenerar con `./scripts/nfr-benchmark.sh`.

### 5.1 Resumen ejecutivo (para el informe)

| Métrica | Escenario | p50 | p95 | Promedio | RPS | Cumple RNF < 3 s |
|---------|-----------|-----|-----|----------|-----|------------------|
| Latencia API `/health` | Secuencial, n=100 | 2,4 ms | 3,5 ms | 2,5 ms | — | N/A |
| Latencia API `/health` | Concurrente, 10 workers | 4,1 ms | 7,4 ms | 4,4 ms | — | N/A |
| RPS API `/health` | 200 req, 10 workers | — | — | — | **~2174 req/s** | N/A |
| Algoritmo greedy | 500 pedidos / 40 riders | 1,7 ms | **2,2 ms** | 1,8 ms | — | **Sí** |
| Asignación E2E | 1 pedido + BD, n=25 | 22,6 ms | **31,8 ms** | 22,6 ms | — | **Sí** |
| Asignación E2E | 100 pedidos READY | — | — | **24,3 ms** | — | **Sí** |

### 5.2 Algoritmo — `PlanningBatchRanker`

| Escenario | Pedidos | Riders | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) |
|-----------|---------|--------|----------|----------|----------|----------|
| rank_50 | 50 | 10 | 0,21 | 0,32 | 0,36 | 0,36 |
| rank_200 | 200 | 25 | 0,23 | 0,35 | 0,35 | 0,35 |
| rank_500 | 500 | 40 | 0,29 | 0,47 | 0,60 | 0,60 |

### 5.3 Algoritmo — `LocalGreedyPickupDeliveryOptimizer`

| Escenario | Pedidos | Riders | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) |
|-----------|---------|--------|----------|----------|----------|----------|
| greedy_100 | 100 | 10 | 1,08 | 1,73 | 1,99 | 1,99 |
| greedy_300 | 300 | 25 | 1,05 | 1,97 | 2,09 | 2,09 |
| greedy_500 | 500 | 40 | 1,74 | **2,17** | 2,37 | 2,37 |

### 5.4 Asignación E2E — `assignForPool`

| Escenario | Detalle | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) | avg (ms) |
|-----------|---------|----------|----------|----------|----------|----------|
| assign_single_order | 25 corridas, 1 pedido | 22,6 | **31,8** | 32,3 | 32,3 | 22,6 |
| assign_high_volume | 100 pedidos READY, 1 corrida | — | — | — | — | **24,3** |

### 5.5 API HTTP — `GET /health`

**Secuencial (n=100)**

| avg | p50 | p95 | p99 | max |
|-----|-----|-----|-----|-----|
| 2,53 ms | 2,43 ms | 3,53 ms | 4,04 ms | 4,37 ms |

**Concurrente (200 req, 10 workers)**

| RPS | Éxitos | Fallos | p50 | p95 | p99 | max |
|-----|--------|--------|-----|-----|-----|-----|
| **2173,9 req/s** | 200 | 0 | 4,11 ms | 7,37 ms | 8,16 ms | 8,75 ms |

---

## 6. Interpretación

### 6.1 Asignación y algoritmo (RNF < 3 s)

El requisito de **menos de 3 segundos en el p95** para asignación y cálculo de ruta se **cumple ampliamente** en las condiciones medidas:

- **Núcleo algorítmico** (500 pedidos, 40 riders): p95 = **2,2 ms** (~1400× por debajo del umbral).
- **Pipeline E2E con base de datos** (1 pedido): p95 = **31,8 ms** (~94× por debajo del umbral).
- **Carga alta** (100 pedidos pending en un pool): **24,3 ms** en una sola ejecución.

Estos resultados validan que el cuello de botella de performance **no está en el optimizador local** del MVP, sino que —en producción— podrían influir factores no cubiertos aquí: latencia de Geoapify, PostgreSQL/Supabase remoto, red móvil y notificaciones push.

### 6.2 Latencia API y RPS

- **`GET /health`** es un endpoint liviano (sin lógica de negocio pesada); sirve como **línea base** del stack HTTP.
- p95 secuencial **3,5 ms** y bajo concurrencia **7,4 ms** indican respuesta consistente en entorno embebido.
- **~2174 req/s** con 10 workers muestra capacidad de procesamiento concurrente del servidor embebido sobre un endpoint trivial; **no representa** la capacidad real del cluster ECS ni la latencia de endpoints autenticados (`POST /orders`, etc.).

### 6.3 Qué no cubren estos tests

| Aspecto | Estado |
|---------|--------|
| Propagación Realtime Supabase (< 1 s) | No medido — requiere protocolo manual o E2E instrumentado |
| Latencia con Geoapify activo | No medido — API key vacía en perfil test |
| 30 pools concurrentes | No medido — fuera de alcance del benchmark |
| Auto-scaling ECS por CPU | No medido — infra con `desired_count` fijo |
| Usabilidad (≤ 3 interacciones) | No medido — pruebas con usuarios |

---

## 7. Conclusiones para el informe

1. Se ejecutaron **tres suites de benchmark automatizadas** reproducibles, alineadas a la crítica de *“métricas no-funcionales medidas (latencia API, tiempo del algoritmo, RPS)”*.
2. El **tiempo del algoritmo** y la **asignación E2E** cumplen el RNF de **p95 < 3 s** con margen muy amplio en entorno de integración.
3. Se documentaron **latencia API** (p95 ≈ 3,5 ms secuencial / 7,4 ms concurrente en `/health`) y **RPS** (~2174 req/s) como referencia del stack embebido.
4. Las mediciones deben interpretarse como **evidencia de integración y diseño**, complementada —si hay URL de deploy— por `./scripts/nfr-benchmark.sh` con `API_BASE_URL`.

---

## 8. Reproducibilidad

```bash
# Desde la raíz del repositorio
./scripts/nfr-benchmark.sh

# Solo tests (sin regenerar reporte manualmente)
cd api && mvn test -Dtest=NfrPlanningBenchmarkTest,NfrApiHttpBenchmarkTest,NfrPlanningAssignmentBenchmarkTest

# Con deploy externo (opcional)
API_BASE_URL=https://tu-dominio ./scripts/nfr-benchmark.sh
```

**Artefactos generados**

| Archivo | Contenido |
|---------|-----------|
| `documentacion/nfr-metricas-reporte.md` | Tablas numéricas autogeneradas |
| `api/target/nfr-benchmark.log` | Salida completa incluyendo líneas `NFR_METRIC` |
| `scripts/generate-nfr-report.py` | Parser log → markdown |

---

## 9. Referencias cruzadas

- Borrador sección informe (metodología RNF amplia): [`validacion-rnf-informe.md`](./validacion-rnf-informe.md)
- Optimizador: [`optimizador.md`](./optimizador.md)
- Requisitos no funcionales (texto original): [`3er ciclo de entregables.md`](./3er%20ciclo%20de%20entregables.md) § Requisitos no Funcionales
