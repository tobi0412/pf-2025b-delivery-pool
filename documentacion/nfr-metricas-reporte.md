# Métricas RNF — reporte generado

**Generado:** 2026-06-14 20:14 UTC  
**Comando:** `./scripts/nfr-benchmark.sh`  
**Log crudo:** `api/target/nfr-benchmark.log`

> Entorno: JUnit + Spring Boot embebido (HTTP real) + H2. Opcional: sección deploy si se pasó `API_BASE_URL`.

## Secciones medidas
- Optimizador local sin red
- Asignacion E2E assignForPool
- Latencia API HTTP embebida

## Resumen para el informe

| Métrica | Escenario | p50 | p95 | Promedio | RPS |
|---------|-----------|-----|-----|----------|-----|
| Latencia API `/health` | secuencial n=100 | 2.4 ms | 3.5 ms | 2.5 ms | — |
| RPS API `/health` | 10 workers, n=200 | — | — | — | 2174 req/s |
| Algoritmo greedy | 500 pedidos / 40 riders (40 iter.) | 1.7 ms | 2.2 ms | 1.8 ms | — |
| Asignación E2E volumen | 100 pedidos READY | — | — | 24.3 ms | — |
| Asignación E2E | 1 pedido READY + BD (25 iter.) | 22.6 ms | 31.8 ms | 22.6 ms | — |

## Detalle por categoría

### api_latency — concurrent (`/health`)

| Métrica | Valor | Unidad |
|---------|-------|--------|
| `avg_ms` | 4.439 | ms |
| `count` | 200 | requests |
| `max_ms` | 8.751 | ms |
| `p50_ms` | 4.114 | ms |
| `p95_ms` | 7.365 | ms |
| `p99_ms` | 8.157 | ms |

### api_latency — sequential (`/health`)

| Métrica | Valor | Unidad |
|---------|-------|--------|
| `avg_ms` | 2.527 | ms |
| `count` | 100 | requests |
| `max_ms` | 4.369 | ms |
| `p50_ms` | 2.426 | ms |
| `p95_ms` | 3.527 | ms |
| `p99_ms` | 4.035 | ms |

### api_rps — concurrent (`/health`)

| Métrica | Valor | Unidad |
|---------|-------|--------|
| `concurrency` | 10 | workers |
| `failures` | 0 | requests |
| `rps` | 2173.9 | req_per_s |
| `success` | 200 | requests |
| `total_requests` | 200 | requests |
| `wall_ms` | 92.000 | ms |

### planning_algo — greedy_100 (`LocalGreedyPickupDeliveryOptimizer`)

| Métrica | Valor | Unidad |
|---------|-------|--------|
| `avg_ms` | 1.174 | ms |
| `count` | 40 | requests |
| `max_ms` | 1.989 | ms |
| `p50_ms` | 1.078 | ms |
| `p95_ms` | 1.728 | ms |
| `p99_ms` | 1.989 | ms |
| `riders` | 10 | riders |
| `shipments` | 100 | orders |

### planning_algo — greedy_300 (`LocalGreedyPickupDeliveryOptimizer`)

| Métrica | Valor | Unidad |
|---------|-------|--------|
| `avg_ms` | 1.247 | ms |
| `count` | 40 | requests |
| `max_ms` | 2.094 | ms |
| `p50_ms` | 1.046 | ms |
| `p95_ms` | 1.967 | ms |
| `p99_ms` | 2.094 | ms |
| `riders` | 25 | riders |
| `shipments` | 300 | orders |

### planning_algo — greedy_500 (`LocalGreedyPickupDeliveryOptimizer`)

| Métrica | Valor | Unidad |
|---------|-------|--------|
| `avg_ms` | 1.766 | ms |
| `count` | 40 | requests |
| `max_ms` | 2.371 | ms |
| `p50_ms` | 1.736 | ms |
| `p95_ms` | 2.173 | ms |
| `p99_ms` | 2.371 | ms |
| `riders` | 40 | riders |
| `shipments` | 500 | orders |

### planning_algo — rank_200 (`PlanningBatchRanker`)

| Métrica | Valor | Unidad |
|---------|-------|--------|
| `avg_ms` | 0.252 | ms |
| `count` | 40 | requests |
| `max_ms` | 0.349 | ms |
| `p50_ms` | 0.234 | ms |
| `p95_ms` | 0.349 | ms |
| `p99_ms` | 0.349 | ms |
| `riders` | 25 | riders |
| `shipments` | 200 | orders |

### planning_algo — rank_50 (`PlanningBatchRanker`)

| Métrica | Valor | Unidad |
|---------|-------|--------|
| `avg_ms` | 0.228 | ms |
| `count` | 40 | requests |
| `max_ms` | 0.360 | ms |
| `p50_ms` | 0.209 | ms |
| `p95_ms` | 0.323 | ms |
| `p99_ms` | 0.360 | ms |
| `riders` | 10 | riders |
| `shipments` | 50 | orders |

### planning_algo — rank_500 (`PlanningBatchRanker`)

| Métrica | Valor | Unidad |
|---------|-------|--------|
| `avg_ms` | 0.324 | ms |
| `count` | 40 | requests |
| `max_ms` | 0.596 | ms |
| `p50_ms` | 0.290 | ms |
| `p95_ms` | 0.473 | ms |
| `p99_ms` | 0.596 | ms |
| `riders` | 40 | riders |
| `shipments` | 500 | orders |

### planning_e2e — assign_high_volume (`PoolAutoAssignmentService.assignForPool`)

| Métrica | Valor | Unidad |
|---------|-------|--------|
| `elapsed_ms` | 24.312 | ms |
| `pending_orders` | 100 | orders |

### planning_e2e — assign_single_order (`PoolAutoAssignmentService.assignForPool`)

| Métrica | Valor | Unidad |
|---------|-------|--------|
| `avg_ms` | 22.573 | ms |
| `count` | 25 | requests |
| `max_ms` | 32.264 | ms |
| `p50_ms` | 22.592 | ms |
| `p95_ms` | 31.766 | ms |
| `p99_ms` | 32.264 | ms |

## Notas de entorno

- entorno-JUnit in process estimator-haversine provider-local
- entorno-SpringBoot integration H2 profile-test provider-local
- entorno-SpringBoot RANDOM PORT profile-test endpoint-/health

## Comparación con objetivos RNF

| Objetivo informe | Umbral | Métrica de este reporte |
|------------------|--------|-------------------------|
| Asignación + ruta p95 | < 3 s | `planning_e2e` p95_ms (E2E) y `planning_algo` p95_ms (núcleo) |
| Latencia API | referencia | `api_latency` sequential p95_ms |
| RPS | referencia | `api_rps` rps en `/health` |
