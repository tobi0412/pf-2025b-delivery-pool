# Benchmark Pool vs Silo: demostrar el beneficio del pool compartido

**Fecha:** 2026-06-22
**Estado:** Diseño (post-grilling, pendiente de implementación)
**Alcance:** `tools/optimizer-bench/` (extensión) + reuso de `tools/optimizer-demo/` (simulador, seed, router, métricas)
**Entregable:** solo **tablas** (CSV + Markdown). Sin GIF/video/mapas.

---

## 1. Problema

DeliveryPool propone que varios comercios **compartan** un pool de repartidores. Hay que **demostrar cuantitativamente** ese beneficio, simulando correctamente y con riders que se comporten como en la vida real, pero **más rápido** que el tiempo real (tiempo comprimido vía timestamps).

Se quieren **dos comparaciones** (matriz reducida, ver §5):

1. **Pool vs Silo** — con el **optimizador real del proyecto** (`local`):
   - **Pool**: 1 pool con *todos* los comercios + *todos* los riders.
   - **Silo**: N pools (1 comercio + sus riders dedicados c/u); métricas **agregadas**.
2. **Optimizador vs baselines** — **solo en modo pool**: `local`/`fifo` (backend) vs `random/nearest/round_robin/stalest/fifo_py` (Python in-sim).

## 2. Qué ya existe (y se reutiliza)

| Pieza | Archivo | Reuso |
|-------|---------|-------|
| Motor de simulación (tiempo comprimido, ruta real, paradas, **stacking**, cash) | `optimizer-demo/scenario_simulator.py` | **Tal cual** |
| Seed de escenario vía REST (crea 1 pool con todo) | `optimizer-demo/scenario_seed.py` | **Extender** para N pools (silo) |
| Definición de escenario + generador custom | `optimizer-demo/scenario_builder.py` | **Extender** (demanda Poisson + hora pico) |
| Orquestación escenario × perfiles × estrategias | `optimizer-bench/optimizer_bench/runner.py` | **Extender** (modos pool/silo, sweep, seeds) |
| Métricas comparables | `optimizer-demo/metrics.py` | **Extender** (creación→entrega, utilización, espera-a-asignación) |
| Router Geoapify | `optimizer-demo/geoapify_routing.py` | **Envolver** con caché persistente |
| Salida CSV | `runner.py` (`_write_summary_csv`) | **Extender** (Markdown + columnas pool/silo) |

> **Lo nuevo real** es el eje **pool-vs-silo** (modelo de negocio), el **generador de demanda estocástica**, el **sweep de carga**, la **agregación multi-seed**, las **3 métricas nuevas** y la **caché de routing**. Lo demás ya está.

## 3. Restricciones no negociables

| Restricción | Detalle |
|-------------|---------|
| Zona congelada | `api/.../planning/**`: solo ejecutar el optimizador real, **no editar** el algoritmo |
| Backend real en el loop | `local` y `fifo` se ejecutan contra la API Spring (`docker-compose.demo.yml`, Postgres :5433) |
| Cero Supabase | Sin `*SUPABASE*` en el entorno ni dependencias |
| Sin `.env` raíz | El agente no lee/crea/edita `.env` del repo; se documenta para el usuario |
| Comparación justa | Pool y silo comparten **exactamente** los mismos pedidos, posiciones, tiempos y **total de riders** (repartidos **equitativo** entre comercios). Lo único que cambia es la pertenencia al pool |

## 4. Decisiones de producto (resultado del grilling)

| Tema | Elección |
|------|----------|
| Eje de comparación | **Ambos** (pool-vs-silo + optimizador-vs-baselines), pero en **matriz reducida** |
| Modelo de silo | **N pools** (1 comercio + riders dedicados); métricas agregadas |
| Partición de riders | **Equitativa** entre comercios (mismo total que el pool) |
| Demanda entre comercios | **Varios escenarios**: uno **desbalanceado** (favorable al pool) y uno **neutro** (honesto) |
| Régimen de carga | **Sweep** de niveles (holgado → ajustado) |
| Llegada de pedidos | **Poisson con hora pico**, con **seed** reproducible |
| Comportamiento de riders | El **actual** (ruta real, paradas, stacking, cash). Sin comportamientos nuevos |
| Métrica SLA | **Descartada** |
| Métricas finales | tiempo de entrega (creación→entrega), km totales, utilización de riders, espera-a-asignación |
| Routing | Geoapify **cacheado/pre-computado** por coordenada (rápido + reproducible, ruta real) |
| Repeticiones | **3 seeds** (perfil quick); 5–10 (perfil full); reportar **promedio ± desvío** |
| Presets de escala | **chico** (~3 com / ~6 riders / ~30 ped / 2 h) y **mediano** (~5 / ~12 / ~80 / 3 h) |
| Salida | **CSV + tabla Markdown** (resumen + desglose por escenario/carga) |
| Presupuesto | Perfil **quick** ~15–30 min; perfil **full** largo/overnight |

## 5. Matriz del experimento (reducida)

Para no explotar el costo con el backend real:

- **Experimento A — Pool vs Silo:** *solo* `local`.
  Ejes: `{escenario} × {nivel de carga} × {seed} × {modo: pool, silo}`.
- **Experimento B — Optimizador vs baselines:** *solo* modo **pool**.
  Ejes: `{escenario} × {nivel de carga} × {seed} × {estrategia}`.
  `local` pool se **reutiliza** del Experimento A (no se recalcula).

### Conteo de corridas backend (perfil quick)

Quick = 2 escenarios × 2 niveles de carga × 3 seeds, preset **chico** (N=3 comercios).

| Bloque | Corridas backend | Cálculo |
|--------|------------------|---------|
| A · pool (`local`) | 12 | 2×2×3 × 1 |
| A · silo (`local`) | 36 | 2×2×3 × N(=3) |
| B · `fifo` pool | 12 | 2×2×3 × 1 |
| B · baselines Python | 60 (offline, baratas) | 2×2×3 × 5 |
| **Total backend** | **60** | + 60 offline |

Estimación: ~60 corridas backend × ~15–25 s (routing cacheado, sin latencia Geoapify) ≈ **15–25 min**. El perfil **full** (preset mediano, 4 niveles de carga, 5–10 seeds) corre en **horas**.

## 6. Arquitectura

```text
optimizer-bench experiment <config.yaml>
        │
        ▼
 ┌─────────────────────────────────────────────────────────┐
 │ ExperimentRunner (NUEVO)                                 │
 │  for escenario in escenarios:                           │
 │    for carga in niveles:                                │
 │      for seed in seeds:                                 │
 │        gen_demanda_poisson(escenario, carga, seed)      │
 │        ── modo POOL ──  seed 1 pool → run local/fifo    │
 │        ── modo SILO ──  seed N pools → run local ×N      │
 │        baselines Python (in-sim, pool)                  │
 │        agregá métricas                                  │
 └───────────┬───────────────────────────┬─────────────────┘
             │ REST (ApiClient)           │ scenario_simulator + router cacheado
             ▼                            ▼
   Spring Boot :8080 (local|fifo)   SimWorld (tiempo comprimido)
             │
             ▼
        Postgres :5433 (demo)
                          │
                          ▼
        agregación multi-seed → summary.csv + report.md
```

### 6.1 Modo SILO (clave de fidelidad)

- Se generan **una sola vez** los pedidos/posiciones/tiempos por `(escenario, carga, seed)`.
- **Pool:** `seed_scenario` actual → 1 pool con N comercios + T riders.
- **Silo:** crear **N pools**, cada uno con **1 comercio** y **T/N riders** (partición equitativa; el resto se reparte de a uno). Cada pedido va al pool de su comercio. Se corre el optimizador real en cada pool y se **suman/concatenan** los resultados antes de calcular métricas.
- **Optimización de costo de seed:** reutilizar comercios/riders ya creados y solo crear los **pools** + membresías por modo, evitando recrear entidades vía REST en cada corrida (ver §9 Riesgos).

### 6.2 Generador de demanda (NUEVO)

- Llegadas **Poisson** con tasa base λ por comercio + **ventana de hora pico** (multiplicador de λ en un intervalo).
- `seed` controla todo (reproducible). Desbalanceo = distintas λ por comercio.
- Produce `ready_at_minutes` por pedido (compatible con `scenario_simulator`/timestamps), sin `sleep`.

### 6.3 Niveles de carga (sweep)

Carga = relación demanda/capacidad. Se barre variando **nº de riders** (o escalando λ) manteniendo lo demás fijo. Etiquetas: `holgado`, `medio`, `ajustado` (+ `saturado` en full).

## 7. Métricas (definiciones precisas)

Todas en **minutos sim** / km / %, agregadas por seed con **media ± desvío**.

| Métrica | Definición | Fuente |
|---------|------------|--------|
| Tiempo de entrega | `delivered_at_sim_min − creation` (creación = t0 del pedido) | `SimOrder.delivered_at_sim_min` (NUEVO agregado creación→entrega) |
| Km totales | Σ km ruteados de todos los viajes | `routed_km_by_spec` (ya existe) |
| Utilización de riders | tiempo del rider en viaje / span del escenario, promediado entre riders | NUEVO: acumular minutos por fase ≠ idle en el `_tick` |
| Espera-a-asignación | `assigned_at_sim_min − ready_at_sim_min` | `SimOrder` (ya tiene ambos campos) |

Para el silo, cada métrica se calcula sobre la **unión** de los N pools.

## 8. Salida (solo tablas)

- `reports/<ts>-<config>/summary.csv` — una fila por `(experimento, escenario, carga, modo/estrategia)` con media ± desvío de las 4 métricas + `n_seeds`.
- `reports/<ts>-<config>/report.md` — dos tablas Markdown:
  - **Tabla A (Pool vs Silo):** columnas = métricas; filas = escenario × carga × {pool, silo}; + columna **% mejora del pool**.
  - **Tabla B (Optimizador vs baselines, pool):** filas = estrategia; columnas = métricas.
- `manifest.json` con seeds, config, versión de sim, λ por comercio, partición de riders.

## 9. Riesgos y mitigaciones

| Riesgo | Mitigación |
|--------|------------|
| Costo de seed REST por corrida (crear comercios/riders/pools N veces) | Reutilizar entidades; crear solo pools+membresías por modo. Medir; si sigue lento, recortar el quick |
| Presupuesto ~15–30 min vs sweep+seeds+ambos presets | Dos perfiles: **quick** (chico, 2 cargas, 3 seeds) y **full** (mediano, 4 cargas, 5–10 seeds) |
| Reproducibilidad con backend real + routing | **Caché de routing** por coordenada (determinista) + seeds fijas. Documentar que el orden de planning del backend puede variar levemente |
| Pool "gana" por construcción (trampa) | Escenario **neutro** obligatorio + reportar % mejora; mismo total de riders y pedidos |
| `local`/`fifo` requieren provider por instancia | Verificar `optimizer_used` esperado (ya se hace); usar `?optimizer=` por query si está disponible, o documentar reinicio |
| Caché de routing inválida si cambian coords | Clave por par de coords redondeadas; invalidar por archivo de caché versionado |

## 10. Plan de implementación (fases)

1. **Caché de routing** (`RouteProvider` envolvente + persistencia en disco). Tests de hit/miss.
2. **Generador de demanda Poisson + hora pico** en `scenario_builder` (con seed). Tests de reproducibilidad y de desbalanceo.
3. **Métricas nuevas** (creación→entrega, utilización, espera-a-asignación) en `metrics.py` + acumulador de utilización en el simulador. Tests numéricos con escenario chico determinista.
4. **Seed de N pools (silo)** en una extensión de `scenario_seed`. Test de aislamiento (un rider de un silo no toma pedidos de otro comercio).
5. **ExperimentRunner** (modos pool/silo, sweep, seeds, agregación) en `optimizer-bench`. Subcomando `optimizer-bench experiment`.
6. **Salida CSV + Markdown** con % mejora y media ± desvío.
7. **Config quick + full** (YAML) y documentación en `optimizer-bench/README.md`.
8. **Corrida de humo** con el preset chico/quick y validación de anomalías.

## 11. Fuera de alcance

- GIF/video/mapas/animaciones.
- Comportamientos nuevos de rider (rechazo, turnos, volver a base, tráfico variable).
- Métrica SLA, costo en $.
- Cambios al algoritmo del optimizador (zona congelada).
```
