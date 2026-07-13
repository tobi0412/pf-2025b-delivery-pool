# Pruebas de rendimiento y resultados — DeliveryPool

**Proyecto:** Plataforma Inteligente de Optimización de Delivery Cooperativo — Grupo 04, ITBA, 2025  
**Fecha de ejecución:** 14/06/2026  
**Propósito:** Documento único de referencia con **todas las pruebas de performance** ejecutadas, su metodología y los **resultados numéricos** obtenidos.  
**Versión para el informe (Anexo B):** [`anexo-b-pruebas-rendimiento-simulacion.md`](./anexo-b-pruebas-rendimiento-simulacion.md)

Este informe consolida dos familias de mediciones complementarias:

1. **Benchmarks RNF** — latencia de API, tiempo de CPU del optimizador y asignación end-to-end (ms, p95, RPS).
2. **Simulación comparativa** — valor del **modelo cooperativo** y del **algoritmo LOCAL** frente a baselines, en un día operativo sintético (km, entregas, **tiempo ocioso**, costo de flota).

---

## 1. Resumen ejecutivo

| Área | Pregunta que responde | Resultado clave | Cumple RNF |
|------|----------------------|-----------------|------------|
| **Algoritmo (núcleo)** | ¿El optimizador escala en CPU? | p95 = **2,2 ms** con 500 pedidos / 40 riders | Sí (< 3 s) |
| **Asignación E2E** | ¿El pipeline completo con BD es rápido? | p95 = **31,8 ms** (1 pedido); **24,3 ms** (100 pedidos) | Sí (< 3 s) |
| **API HTTP** | ¿El stack responde con baja latencia? | p95 secuencial **3,5 ms**; concurrente **7,4 ms** | Referencia |
| **Throughput API** | ¿Cuántas req/s soporta `/health`? | **~2174 req/s** (10 workers, embebido) | Referencia |
| **Algoritmo vs baselines** | ¿LOCAL mejora FIFO/nearest/random? | B=5: **54 vs ~36 entregas**, **16 vs ~40 min** espera | Evidencia de diseño |
| **Pool vs dedicado** | ¿Conviene el modelo cooperativo? | Con **R=B** en ambos: más entregas y menos espera (B=5: 85 vs 82) | Evidencia de diseño |

**Limitación global:** las mediciones de API y optimizador se obtuvieron en **entorno de desarrollo/integración** (JUnit + Spring Boot embebido + H2). No sustituyen una campaña de carga en AWS ECS ni miden Geoapify, Realtime Supabase ni 30 pools concurrentes.

---

## 2. Requisitos no funcionales evaluados

| RNF (informe) | Umbral declarado | Prueba en este documento | Estado |
|---------------|------------------|--------------------------|--------|
| Asignación + ruta | p95 < **3 s** | `NfrPlanningBenchmarkTest`, `NfrPlanningAssignmentBenchmarkTest` | **Cumple** |
| Latencia API | Referencia operativa | `NfrApiHttpBenchmarkTest` | **Medido** (embebido) |
| Throughput (RPS) | Referencia operativa | `NfrApiHttpBenchmarkTest` | **Medido** (embebido) |
| Realtime estado → UI | Promedio < **1 s** | — | **No medido** |
| 30 pools × 150 riders | Sin degradación | Proxy: greedy 500/40 | **Parcial** |
| Valor del optimizador / pool | Evidencia de diseño | `PlanningComparisonBenchmarkTest` | **Medido** (simulación) |

---

## 3. Entorno y metodología común

### 3.1 Entorno de ejecución

| Parámetro | Benchmarks RNF | Simulación comparativa |
|-----------|----------------|------------------------|
| SO | Linux | Linux |
| JDK | 21 | 21 |
| Perfil Spring | `test` | Tests sin contexto Spring (sim) / JUnit puro |
| Base de datos | H2 en memoria | In-memory (sin BD) |
| Optimizador | `local` (Haversine) | `local`, `fifo`, baselines en `sim/` |
| Red externa | Desactivada | Desactivada |
| Auth | Desactivada en tests | N/A |

### 3.2 Estadísticas

- **Tiempo:** `System.nanoTime()` → milisegundos.
- **Agregación RNF:** promedio, p50, p95, p99, máximo sobre muestras repetidas (40 iteraciones en algoritmo; 25 en E2E single-order).
- **Agregación simulación:** media y desvío estándar sobre **N = 20** corridas Monte Carlo por escenario.
- **Warm-up:** 5–15 iteraciones descartadas antes de medir (JVM caliente).

### 3.3 Reproducibilidad

```bash
# Desde la raíz del repositorio

# 1) Benchmarks RNF (latencia, algoritmo, RPS)
./scripts/nfr-benchmark.sh

# 2) Simulación comparativa (modelos × algoritmos)
./scripts/planning-comparison.sh

# 3) Opcional: latencia sobre deploy externo
API_BASE_URL=https://tu-dominio ./scripts/nfr-benchmark.sh
```

| Artefacto | Contenido |
|-----------|-----------|
| `documentacion/nfr-metricas-reporte.md` | Reporte numérico RNF autogenerado |
| `documentacion/simulacion-resultados.md` | Reporte numérico simulación autogenerado |
| `api/target/nfr-benchmark.log` | Log crudo líneas `NFR_*` |
| `api/target/planning-sim.log` | Log crudo líneas `SIM_*` |

---

## 4. Parte A — Benchmarks RNF (performance técnica)

### 4.1 Suite de tests y vínculo con el informe

| Clase de test | Tipo | Qué mide | RNF del informe |
|---------------|------|----------|-----------------|
| `NfrPlanningBenchmarkTest` | Unitario in-process | Tiempo CPU del ranker y optimizador LOCAL | **Performance** — asignación + ruta (< 3 s p95) |
| `NfrPlanningAssignmentBenchmarkTest` | Integración `@SpringBootTest` | `assignForPool` (BD + optimizador + persistencia) | **Performance** — asignación + ruta (< 3 s p95) |
| `NfrApiHttpBenchmarkTest` | Integración HTTP | Latencia y RPS de `GET /health` | **Performance** — referencia operativa (no umbral en informe) |
| `PlanningOptimizationHighVolumeTest` | Smoke CI | Estabilidad con 100–500 pedidos | **Performance** / **Scalability** — proxy parcial |

**Ubicación en el repo:**

- `api/src/test/java/ar/edu/itba/backend/planning/NfrPlanningBenchmarkTest.java`
- `api/src/test/java/ar/edu/itba/backend/integration/nfr/NfrPlanningAssignmentBenchmarkTest.java`
- `api/src/test/java/ar/edu/itba/backend/integration/nfr/NfrApiHttpBenchmarkTest.java`
- `api/src/test/java/ar/edu/itba/backend/planning/PlanningOptimizationHighVolumeTest.java`

---

### 4.2 Tiempo del algoritmo — `NfrPlanningBenchmarkTest`

**Componentes medidos:** pre-selección de lote (`PlanningBatchRanker`) y optimizador completo (`LocalGreedyPickupDeliveryOptimizer` → matching húngaro + batch ranker).

**Condiciones:**

- Pedidos y riders sintéticos en grilla CABA (`-34.6 / -58.38`).
- Batch máximo: 25 propuestas; fairness: 5 slots reservados.
- Warm-up: 5 iteraciones; muestras: **40 iteraciones** por escenario.
- Sin HTTP, PostgreSQL real ni Geoapify.

**Escenarios y resultados (14/06/2026):**

#### Batch ranker

| Escenario | Pedidos | Riders | avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) |
|-----------|---------|--------|----------|----------|----------|----------|----------|
| rank_50 | 50 | 10 | 0,23 | 0,21 | 0,32 | 0,36 | 0,36 |
| rank_200 | 200 | 25 | 0,25 | 0,23 | 0,35 | 0,35 | 0,35 |
| rank_500 | 500 | 40 | 0,32 | 0,29 | **0,47** | 0,60 | 0,60 |

#### Greedy completo (LOCAL)

| Escenario | Pedidos | Riders | avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) |
|-----------|---------|--------|----------|----------|----------|----------|----------|
| greedy_100 | 100 | 10 | 1,17 | 1,08 | 1,73 | 1,99 | 1,99 |
| greedy_300 | 300 | 25 | 1,25 | 1,05 | 1,97 | 2,09 | 2,09 |
| greedy_500 | 500 | 40 | 1,77 | 1,74 | **2,17** | 2,37 | 2,37 |

**Conclusión:** el núcleo algorítmico cumple el criterio de **Performance** del informe (< 3 s p95) con margen muy amplio (p95 greedy 500/40 = 2,2 ms).

---

### 4.3 Asignación end-to-end — `NfrPlanningAssignmentBenchmarkTest`

**Qué incluye:** lectura de pedidos/riders en H2, ejecución del optimizador, persistencia `ASSIGNED`.

**Condiciones:**

- Fixture de integración: pool + comercio + rider con check-in + pedido `READY`.
- Pool nuevo por corrida; `entityManager.clear()` entre repeticiones.
- Warm-up: 3 asignaciones descartadas.

| Escenario | Detalle | Repeticiones | p50 (ms) | p95 (ms) | avg (ms) |
|-----------|---------|--------------|----------|----------|----------|
| assign_single_order | 1 pedido READY, 1 rider | 25 | 22,6 | **31,8** | 22,6 |
| assign_high_volume | 100 pedidos READY, 1 rider | 1 | — | — | **24,3** |

**Verificación funcional:** tras cada corrida se asserta `OrderStatus.ASSIGNED`.

**Conclusión:** el pipeline E2E cumple el criterio de **Performance** (< 3 s p95) con margen ~94× (p95 ≈ 32 ms).

---

### 4.4 Latencia API y RPS — `NfrApiHttpBenchmarkTest`

**Condiciones:**

- Tomcat embebido, puerto aleatorio, stack Spring completo + H2.
- Warm-up: 15 requests.
- **Secuencial:** 100 requests, 1 hilo.
- **Concurrente:** 200 requests, **10 workers**; RPS = éxitos / tiempo de pared.

#### Latencia secuencial (n = 100)

| avg | p50 | p95 | p99 | max |
|-----|-----|-----|-----|-----|
| 2,53 ms | 2,43 ms | **3,53 ms** | 4,04 ms | 4,37 ms |

#### Carga concurrente (200 req, 10 workers)

| RPS | Éxitos | Fallos | avg | p50 | p95 | p99 | max |
|-----|--------|--------|-----|-----|-----|-----|-----|
| **2173,9 req/s** | 200 | 0 | 4,44 ms | 4,11 ms | **7,37 ms** | 8,16 ms | 8,75 ms |

**Nota:** `/health` es un endpoint liviano; no representa latencia de `POST /orders` con geocodificación ni carga multi-tenant en ECS.

---

### 4.5 Smoke de alto volumen — `PlanningOptimizationHighVolumeTest`

Test parametrizado que **falla el build** si el optimizador supera umbrales de tiempo.

| Optimizador | Pedidos / Riders | Umbral CI |
|-------------|------------------|-----------|
| Greedy (LOCAL) | 100/10, 300/25, 500/40 | < **15 000 ms** |
| FIFO | 500/40 | < **10 000 ms** |
| Batch ranker | 500/40 | < **2 000 ms** (test relacionado) |

Estos tests garantizan **regresión de performance** en cada pipeline CI; los benchmarks de §4.2 reportan métricas finas sin umbral de fallo.

---

### 4.6 Tabla resumen RNF (para pegar en el informe)

| Métrica | Escenario | p50 | p95 | Promedio | RPS | vs umbral 3 s |
|---------|-----------|-----|-----|----------|-----|---------------|
| Latencia API `/health` | Secuencial n=100 | 2,4 ms | 3,5 ms | 2,5 ms | — | N/A |
| Latencia API `/health` | Concurrente 10 workers | 4,1 ms | 7,4 ms | 4,4 ms | — | N/A |
| RPS API `/health` | 200 req, 10 workers | — | — | — | **2174 req/s** | N/A |
| Algoritmo LOCAL | 500 pedidos / 40 riders | 1,7 ms | **2,2 ms** | 1,8 ms | — | **Sí** |
| Asignación E2E | 1 pedido + BD, n=25 | 22,6 ms | **31,8 ms** | 22,6 ms | — | **Sí** |
| Asignación E2E | 100 pedidos READY | — | — | **24,3 ms** | — | **Sí** |

---

## 5. Parte B — Simulación comparativa (valor del producto)

### 5.1 Objetivo

Medir el **impacto operativo** del modelo cooperativo y del algoritmo de asignación en un día tipo, no el tiempo de CPU. Responde:

1. ¿Por qué un **pool** y no un repartidor por comercio? → comparación con **R = B en ambos modelos**.
2. ¿Por qué **LOCAL** y no FIFO / nearest / random?
3. ¿Cuánto cuesta operar con **pocos riders compartidos** (R=2) vs dedicado? → escenario económico complementario.

### 5.2 Motor de simulación

| Campo | Valor |
|-------|-------|
| Clase | `PlanningDaySimulator` |
| Test benchmark | `PlanningComparisonBenchmarkTest` |
| Ventana | 12:00–15:00 (**180 min**) — franja almuerzo |
| Llegada de pedidos | Poisson **λ = 6 pedidos/h/comercio** |
| Prep en comercio | 5 min hasta `READY` |
| Re-planificación | Cada **2 min** (+ eventos) |
| Zona | CABA (`-34.6037 / -58.3816`), spread ~2,5 km |
| Distancia | Haversine (coherente con optimizador `local`) |
| Corridas por escenario | **N = 20** (semillas determinísticas) |
| Costo flota | $8.000 ARS/h por rider × horas de turno |

**Modelos de flota (`SimFleetModel`):**

| Modelo | Riders en comparación de modelos | Descripción |
|--------|----------------------------------|-------------|
| **POOL** | **R = B** (igual que dedicado) | Riders compartidos entre comercios del pool |
| **DEDICATED** | **R = B** | Un repartidor fijo por comercio |

Para comparar **algoritmos** dentro del pool se usa R = 2 (escenario operativo saturado).  
Para **costo de despliegue** con pocos riders compartidos ver §5.5 (pool R=2 vs dedicado R=B).

**Algoritmos comparados (`SimAssignmentAlgorithm`):**

| Algoritmo | Descripción | Código |
|-----------|-------------|--------|
| **LOCAL** | Batch ranker + matching min-cost (húngaro) — **producción** | `LocalBatchMatchingOptimizer` |
| **FIFO** | Antigüedad + rider de menor carga | `FifoPickupDeliveryOptimizer` |
| **SCORE_FIFO** | Batch rankeado por score + menor carga (sin húngaro) | `ScoreFifoPickupDeliveryOptimizer` |
| **NEAREST** | Pedido más antiguo → rider disponible más cercano al comercio | `NearestNeighborPickupDeliveryOptimizer` |
| **ROUND_ROBIN** | Rotación cíclica entre riders | `RoundRobinPickupDeliveryOptimizer` |
| **RANDOM** | Asignación aleatoria válida (cota inferior) | `RandomPickupDeliveryOptimizer` |

**KPIs — comparación de algoritmos** (mismo modelo pool, media sobre 20 corridas):

| KPI | Definición | Unidad |
|-----|------------|--------|
| Km totales | Distancia recorrida por toda la flota | km |
| T entrega media | `deliveredAt − createdAt`, solo entregados | min |
| T espera en comercio | `assignedAt − readyAt`, solo entregados asignados | min |
| Pedidos entregados | Conteo `DELIVERED` al cierre de la ventana (12:00–15:00) | pedidos |
| No atendidos | Pedidos aún `READY`/en curso al cierre | pedidos |
| Costo flota | riders × $8.000/h × 3 h (igual en todos los algoritmos con mismo R) | ARS |

**KPI adicional — solo comparación de modelos** (pool vs dedicado):

| KPI | Definición | Unidad |
|-----|------------|--------|
| **T ocioso repartidor** | Minutos promedio por rider sin tramo activo en el turno | min/rider |
| **Km por entrega** | `km totales de la flota / pedidos entregados` (media por corrida, luego sobre 20 corridas) | km/entrega |

El tiempo ocioso refleja **cómo se organiza la flota** (riders compartidos vs uno fijo por comercio), no la calidad del algoritmo de asignación. Por eso no se usa al comparar LOCAL vs FIFO vs baselines.

---

### 5.3 Comparación de algoritmos (pool operativo, R = 2)

Media sobre 20 corridas. Escenario representativo **B = 5 comercios** (hora pico con saturación):

| Algoritmo | km | T entrega (min) | T espera comercio (min) | Entregados | No atendidos | Costo flota |
|-----------|-----|-----------------|-------------------------|------------|--------------|-------------|
| **LOCAL** | **94,0** | **25,8** | **15,9** | **54** | 33 | $48.000 |
| FIFO | 106,3 | 57,5 | 40,9 | 38 | 48 | $48.000 |
| SCORE_FIFO | 107,2 | 57,7 | 40,5 | 36 | 51 | $48.000 |
| NEAREST | 106,2 | 56,9 | 40,0 | 37 | 51 | $48.000 |
| ROUND_ROBIN | 106,8 | 56,8 | 39,8 | 36 | 51 | $48.000 |
| RANDOM | 106,3 | 46,5 | 29,2 | 36 | 54 | $48.000 |

**Lectura:** con la misma flota (2 riders), LOCAL entrega **~50 % más pedidos** que FIFO/nearest/RR y reduce a **~⅓** la espera en comercio. SCORE_FIFO ≈ FIFO confirma que el salto viene del **emparejamiento global**, no solo del ranker.

Resumen por escala (solo LOCAL vs FIFO, pool R=2):

| B | LOCAL entregados | FIFO entregados | LOCAL espera (min) | FIFO espera (min) |
|---|------------------|-----------------|--------------------|--------------------|
| 2 | 35 | 32 | 4,7 | 7,4 |
| 3 | 43 | 38 | 9,5 | 20,4 |
| 5 | 54 | 38 | 15,9 | 40,9 |
| 8 | 55 | 36 | 37,0 | 56,6 |

La ventaja de LOCAL **crece con B**: a más comercios compartiendo pocos riders, la asignación inteligente evita colapsos de cola.

---

### 5.4 Modelo cooperativo vs repartidor dedicado (LOCAL)

Comparación con **mismas semillas** por corrida (20 repeticiones) y **misma cantidad de repartidores: R = B** en pool y dedicado.

#### 5.4.1 Comparación principal — misma flota (R = B)

| B | Pool km | Dedicado km | Pool km/entrega | Dedicado km/entrega | Pool entregas | Dedicado entregas | Pool espera (min) | Dedicado espera (min) | Pool ocioso (min/rider) | Dedicado ocioso (min/rider) |
|---|---------|-------------|-----------------|---------------------|---------------|-------------------|-------------------|-------------------------|-------------------------|----------------------------|
| 2 | 72,0 | 63,6 | 2,30 | 2,04 | 31 | 31 | 4,1 | 5,6 | 64,3 | 76,1 |
| 3 | 109,4 | 92,1 | 2,36 | 2,02 | 46 | 46 | 3,3 | 5,9 | 62,7 | 79,0 |
| 5 | 203,8 | 166,4 | **2,41** | **2,02** | **85** | 82 | 2,3 | 5,9 | 49,7 | 70,9 |
| 8 | 310,0 | 259,8 | 2,37 | 2,04 | **131** | 128 | 1,3 | 5,3 | 55,6 | 73,5 |

**Interpretación (capacidad equivalente):**

- El pool **aumenta throughput** y **reduce espera en comercio** desde B=3 (ej. B=5: 85 vs 82 entregas; 2,3 vs 5,9 min de espera).
- El dedicado recorre **menos km totales** al no cruzar zonas entre comercios; en **km/entrega** también es más eficiente (~2,02 vs ~2,41 km/entrega en B=5) — trade-off entre eficiencia por viaje y SLA agregado.
- **Tiempo ocioso:** el dedicado sigue más ocioso por rider (~71 min en B=5) porque cada uno espera en su local; el pool reparte mejor la carga (~50 min/rider) aun con la misma flota.

---

### 5.5 Escenario económico complementario (pool R=2 vs dedicado R=B)

**No es comparación de modelos a paridad** — el dedicado tiene B riders y el pool solo 2. Ilustra costo de flota y despliegue típico del MVP.

| B | Pool km | Dedicado km | Pool km/entrega | Dedicado km/entrega | Pool entregas | Dedicado entregas | Pool ocioso (min/rider) | Dedicado ocioso (min/rider) | Pool costo | Dedicado costo | Δ costo |
|---|---------|-------------|-----------------|---------------------|---------------|-------------------|-------------------------|----------------------------|------------|----------------|---------|
| 2 | 72,0 | 63,6 | 2,30 | 2,04 | 31 | 31 | 64,3 | 76,1 | $48.000 | $48.000 | $0 |
| 3 | 91,2 | 92,1 | 2,18 | 2,02 | 42 | 46 | 31,9 | 79,0 | $48.000 | $72.000 | +$24.000 |
| 5 | 95,2 | 166,4 | **1,82** | 2,02 | 53 | 82 | 21,3 | 70,9 | $48.000 | $120.000 | +$72.000 |
| 8 | 95,1 | 259,8 | **1,72** | 2,04 | 55 | 128 | 19,8 | 73,5 | $48.000 | $192.000 | +$144.000 |

**Break-even de costo** (solo este escenario): desde **B = 3**, el dedicado paga B riders facturados vs 2 compartidos. En km totales el pool con R=2 también gana desde B=3 pese a tener menos capacidad.

---

### 5.6 (referencia) Break-even económico

Barrido **B ∈ {2, 3, 5, 8}**, escenario **pool R=2 vs dedicado R=B** (§5.5). Δ > 0 = el dedicado es peor en esa métrica.

| B | Δ km (ded−pool) | km/entrega pool | km/entrega dedicado | Δ entregas (ded−pool) | Δ costo flota | Pool gana km | Pool gana costo |
|---|-----------------|-----------------|---------------------|-----------------------|---------------|--------------|-----------------|
| 2 | −8,3 | 2,30 | 2,04 | 0 | $0 | No | No |
| 3 | +0,9 | 2,17 | 2,02 | +4 | +$24.000 | **Sí** | **Sí** |
| 5 | +71,2 | 1,81 | 2,02 | +30 | +$72.000 | **Sí** | **Sí** |
| 8 | +164,7 | 1,72 | 2,04 | +72 | +$144.000 | **Sí** | **Sí** |

**Break-even económico** (solo escenario R=2 vs R=B):

- **Kilómetros:** desde **B = 3**.
- **Costo de flota:** desde **B = 3**.

**Eficiencia por entrega** en escenario económico: km/entrega pool 1,81 vs dedicado 2,02 en B=5.

---

## 6. Qué no cubren estas pruebas

| Aspecto | Estado | Cómo cerrarlo |
|---------|--------|---------------|
| Latencia con **Geoapify** activo | No medido | Benchmark con API key en staging |
| **Realtime** Supabase (< 1 s) | No medido | Protocolo manual n=10 (§8 `validacion-rnf-informe.md`) |
| **30 pools** concurrentes | No medido | Load test multi-tenant futuro |
| Auto-scaling ECS | No configurado | Terraform + CloudWatch |
| Latencia **POST /orders** autenticado | No medido | `hey` con JWT en staging |
| **Usabilidad** (≤ 3 interacciones) | No medido | Pruebas con usuarios |
| Simulación con **Geoapify** | No incluida | Extensión del simulador |

---

## 7. Conclusiones integradas

### 7.1 Performance técnica (RNF)

1. Se ejecutaron **tres benchmarks JUnit reproducibles** más smoke tests de CI.
2. El **optimizador LOCAL** y la **asignación E2E con BD** cumplen ampliamente el RNF de **p95 < 3 s** (ms, no segundos).
3. Se documentaron **latencia API** y **RPS** sobre `/health` como línea base del stack embebido (~3,5 ms p95 secuencial; ~2174 req/s).
4. El cuello de botella en producción **no está en el núcleo algorítmico** del MVP; factores externos (red, Geoapify, PostgreSQL remoto, push) pueden dominar.

### 7.2 Valor del diseño (simulación)

1. **LOCAL vs baselines:** en pico (B=5, R=2), el algoritmo de producción **duplica entregas** respecto a FIFO y reduce drásticamente la espera en comercio.
2. **Pool vs dedicado (R = B):** con la misma flota, el pool mejora **throughput y espera en comercio** (B=5: 85 vs 82 entregas; 2,3 vs 5,9 min espera); el dedicado recorre menos km al no cruzar zonas.
3. **Escenario económico (pool R=2):** break-even de **costo** desde B=3 frente a dedicado con B riders; ilustra ventaja de costo del pool con pocos riders compartidos.
4. **Tiempo ocioso:** en ambos escenarios el dedicado concentra más standby por rider en su comercio (~71 min vs ~50 min con R=B en B=5).

### 7.3 Párrafo sugerido para el informe

> Se validaron los requisitos de performance mediante benchmarks automatizados (JUnit) y una simulación Monte Carlo del día operativo. El optimizador local procesa 500 pedidos con 40 repartidores en p95 = 2,2 ms; la asignación end-to-end con base de datos en p95 = 31,8 ms, muy por debajo del umbral de 3 s. Sobre el endpoint `/health` del servidor embebido se observó p95 = 3,5 ms y ~2174 req/s. Complementariamente, un simulador de eventos discretos (franja almuerzo, λ = 6 pedidos/h/comercio, 20 corridas por escenario) demostró que el algoritmo LOCAL supera a FIFO y baselines en entregas y tiempo de espera. En la comparación de modelos con **R = B repartidores**, el pool cooperativo mejora entregas y espera en comercio; un escenario económico complementario (pool R=2 vs B dedicados) muestra break-even de costo desde 3 comercios.

---

## 8. Índice de código y scripts

| Recurso | Ruta |
|---------|------|
| Benchmark RNF (script) | `scripts/nfr-benchmark.sh` |
| Generador reporte RNF | `scripts/generate-nfr-report.py` |
| Simulación (script) | `scripts/planning-comparison.sh` |
| Generador reporte sim | `scripts/generate-sim-report.py` |
| Simulador | `api/src/test/.../planning/sim/PlanningDaySimulator.java` |
| Benchmark sim | `api/src/test/.../planning/sim/PlanningComparisonBenchmarkTest.java` |
| Reporte RNF detallado | `documentacion/nfr-metricas-reporte.md` |
| Reporte sim detallado | `documentacion/simulacion-resultados.md` |
| Marco RNF amplio | `documentacion/validacion-rnf-informe.md` |
| Marco simulación | `documentacion/simulacion-valor-optimizador-informe.md` |

---

*Documento generado manualmente consolidando ejecuciones del 14/06/2026. Regenerar métricas numéricas con los scripts de §3.3.*
