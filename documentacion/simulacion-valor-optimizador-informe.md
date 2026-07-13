# Simulación comparativa — valor del optimizador y del modelo cooperativo

**Proyecto:** DeliveryPool — Grupo 04, ITBA, 2025  
**Propósito:** Marco para el informe que demuestre, con **métricas cuantitativas**, el valor de (1) el **modelo cooperativo** vs reparto dedicado, (2) el **algoritmo de asignación** vs baselines, y (3) el **break-even de escala**.  
**Complementa:** [`optimizador.md`](./optimizador.md), [`modelo-de-costos-informe.md`](./modelo-de-costos-informe.md), [`nfr-tests-ejecutados.md`](./nfr-tests-ejecutados.md).

---

## 1. Idea central para el informe

> *“Corrimos N simulaciones de un día operativo tipo (franja almuerzo), con los mismos pedidos, comercios y flota; variamos solo el **modelo de negocio** o el **algoritmo de asignación**; medimos las mismas KPIs.”*

Eso permite responder tres preguntas de defensa:

1. **¿Por qué un pool y no un repartidor por comercio?** → comparación de modelos + break-even.
2. **¿Por qué un optimizador y no FIFO?** → comparación de algoritmos.
3. **¿Cuánto mejora en la práctica?** → tabla de métricas con intervalos (promedio ± desvío sobre N corridas).

---

## 2. Métricas (KPIs) — tabla unificada

Todas las comparaciones usan **las mismas columnas**. Así el lector puede contrastar modelos y algoritmos en una sola grilla mental.

| KPI | Símbolo | Definición operativa | Unidad | Por qué importa |
|-----|---------|----------------------|--------|-----------------|
| **Kilómetros totales** | \(D_{\text{tot}}\) | Suma de distancia recorrida por la flota en la simulación (pickup comercio → cliente, entre entregas con posición actualizada) | km | Eficiencia logística; proxy de combustible y desgaste |
| **Tiempo medio de entrega** | \(\bar{T}_{\text{ent}}\) | Promedio de \(t_{\text{entrega}} - t_{\text{creación}}\) (o desde `READY`) por pedido entregado | min | Experiencia del cliente |
| **Tiempo ocioso del repartidor** | \(\bar{T}_{\text{ocioso}}\) | Fracción o minutos en que el rider está **en turno** pero sin pedido activo (disponible, sin `IN_TRAVEL`) | min o % del turno | Costo socializado en pool (tramo α del honorario) |
| **Espera del pedido en el comercio** | \(\bar{T}_{\text{esp}}\) | Promedio de \(t_{\text{asignación}} - t_{\text{ready}}\) (pedido listo → rider asignado) | min | Presión operativa del local en hora pico |
| **Pedidos por día (throughput)** | \(N_{\text{día}}\) | Pedidos `DELIVERED` en la ventana simulada | pedidos | Capacidad del sistema |
| **Pedidos no atendidos** | \(N_{\text{drop}}\) | Pedidos que siguen `READY` al fin de la ventana | pedidos | Saturación / SLA incumplido |
| **Costo logístico del período** (opcional) | \(C_{\text{flota}}\) | Horas facturables × tarifa hora (modelo § honorarios) | ARS | Enlace con REQ 7 |

**Métricas derivadas útiles en gráficos**

- **km por entrega:** \(D_{\text{tot}} / N_{\text{día}}\)
- **Utilización de flota:** \(1 - \bar{T}_{\text{ocioso}} / T_{\text{turno}}\)
- **p95 de espera en comercio:** cola en hora pico (más honesto que solo promedio)

---

## 3. Protocolo de simulación

### 3.1 Escenario base (día tipo)

| Parámetro | Valor sugerido (informe) | Notas |
|-----------|--------------------------|-------|
| Ventana | 12:00–15:00 (3 h) — almuerzo | Alineado a RNF Availability |
| Zona | Pool urbano ~5 km radio (CABA barrial) | Coords tipo `-34.60 / -58.38` |
| Comercios | \(B \in \{2, 3, 5, 8\}\) | Barrido para break-even |
| Riders en turno | \(R \in \{1, 2, 3, 5\}\) | |
| Llegada de pedidos | Poisson o uniforme: \(\lambda\) pedidos/h por comercio | Ej.: 4–8 pedidos/h/comercio en pico |
| Tiempo en `READY` | Fijo 5 min o distribución | Desde creación hasta “listo para retirar” |
| Tiempo servicio entrega | Distancia / velocidad nominal (6 m/s pico, 9 m/s valle) | Ya en `PlanningNominalSpeed` |
| Re-planificación | Cada 2–5 min o al evento `READY` | Como producción |
| Corridas Monte Carlo | **N = 30–50** por celda (modelo × algoritmo × escala) | Reportar media ± σ o IC 95 % |

### 3.2 Texto metodológico (copiar al informe)

> Se implementó un simulador de eventos discretos que replica la franja de almuerzo. En cada corrida se genera la misma semilla de llegadas de pedidos (o semillas independientes con \(\lambda\) fijo). Se ejecuta la política de asignación bajo evaluación hasta el cierre de la ventana. Las métricas se agregan por corrida y se reportan estadísticas sobre **N repeticiones**. El estimador de distancia en simulación local es **Haversine** (coherente con el optimizador `local` en producción).

### 3.3 Qué ya existe en el repo vs qué falta

| Componente | Estado | Ubicación |
|------------|--------|-----------|
| Optimizador **local** (min-cost / húngaro + batch ranker) | ✅ Producción | `LocalBatchMatchingOptimizer` |
| Optimizador **FIFO** | ✅ Baseline | `FifoPickupDeliveryOptimizer` |
| Optimizador **Geoapify** | ✅ Opcional | `GeoapifyRoutePlannerPickupDeliveryOptimizer` |
| Fixtures geográficos (grilla pedidos/riders) | ✅ Tests | `PlanningTestFixtures` |
| Benchmark de **tiempo CPU** | ✅ | `NfrPlanningBenchmarkTest` |
| **Simulador de día completo** con KPIs agregadas | 🔲 Propuesto | Ver §7 — `PlanningDaySimulatorBenchmarkTest` |
| Round Robin / Nearest puro | 🔲 Baselines a implementar en sim | §5.3 |

---

## 4. Comparación entre modelos de negocio

### 4.1 Modelos a contrastar

| Modelo | Descripción | Asignación | Costo flota |
|--------|-------------|------------|-------------|
| **A — Pool cooperativo (DeliveryPool)** | \(B\) comercios, \(R\) riders compartidos, un solo pool | Optimizador elegido (local por defecto) | Horas × tarifa; reparto α + dinámico entre comercios |
| **B — Un repartidor por comercio** | Cada comercio contrata **1 rider dedicado** | Solo pedidos de ese local; rider vuelve al comercio tras cada entrega | \(B \times\) horas dedicadas (sin compartir standby) |
| **C — Pool + FIFO (control)** | Mismo pool que A | FIFO (sin optimización de distancia) | Igual que A — aísla el efecto **modelo** vs **algoritmo** |

**Hipótesis esperadas (para validar en simulación)**

- **A vs B:** A gana en \(D_{\text{tot}}\) y \(N_{\text{día}}\) cuando \(B > R\) y pedidos están mezclados en el espacio; B puede parecer “más simple” pero duplica ocioso en valle.
- **Break-even:** existe un \(B^\*\) donde el pool reduce km o costo total respecto a dedicados.

### 4.2 Break-even de escala

Definir **función de ventaja** del pool (por corrida o promedio sobre N):

\[
\Delta_{\text{km}} = D_{\text{tot}}^{(B)} - D_{\text{tot}}^{(A)}
\qquad
\Delta_{\text{costo}} = C_{\text{flota}}^{(B)} - C_{\text{flota}}^{(A)}
\]

**Break-even (km):** menor \(B\) tal que \(\mathbb{E}[\Delta_{\text{km}}] > 0\) con \(R\) fijo.

**Break-even (costo):** incorporar honorarios:

- Modelo B: \(C_B \approx B \times H_{\text{h}} \times T_{\text{ventana}}\) (cada rider factura turno completo aunque tenga pocos pedidos).
- Modelo A: \(C_A \approx R \times H_{\text{h}} \times T_{\text{ventana}}\) con \(R \ll B\) posible.

Ejemplo narrativo para el informe:

> Con 2 comercios y 1 rider compartido, el dedicado duplica horas de standby. Con 5 comercios y 2 riders, el pool concentra entregas en rutas más cortas; la simulación muestra break-even en **\(B^\* = 3\)** comercios (promedio de 40 corridas, \(\lambda = 6\) pedidos/h/comercio).

**Gráfico recomendado:** eje X = número de comercios \(B\), eje Y = \(\Delta_{\text{km}}\) o \(\Delta_{\text{costo}}\) (barras con IC 95 %).

### 4.3 Tabla plantilla — modelos

| Escenario | B | R | λ ped/h/com | Modelo | \(\bar{D}_{\text{tot}}\) (km) | \(\bar{T}_{\text{ent}}\) (min) | \(\bar{T}_{\text{esp}}\) (min) | \(N_{\text{día}}\) | \(C_{\text{flota}}\) (ARS) |
|-----------|---|---|-------------|--------|-------------------------------|--------------------------------|---------------------------------|---------------------|----------------------------|
| P01 | 2 | 1 | 6 | Pool + local | _sim_ | _sim_ | _sim_ | _sim_ | _sim_ |
| P02 | 2 | 2 | 6 | Dedicado | _sim_ | _sim_ | _sim_ | _sim_ | _sim_ |
| P03 | 5 | 2 | 8 | Pool + local | _sim_ | _sim_ | _sim_ | _sim_ | _sim_ |
| P04 | 5 | 5 | 8 | Dedicado | _sim_ | _sim_ | _sim_ | _sim_ | _sim_ |

---

## 5. Comparación entre algoritmos de asignación

### 5.1 Algoritmos — mapa al código

| Algoritmo | Idea | ¿En repo? | Config / clase | Rol en el informe |
|-----------|------|-----------|----------------|-------------------|
| **Local min-cost (DeliveryPool)** | Batch rankeado + emparejamiento por costo reducido (húngaro), anti-starvation, refill | ✅ Default | `LocalBatchMatchingOptimizer`, `planningOptimizerProvider=local` | **Propuesta del sistema** |
| **FIFO** | Pedido más antiguo → rider con **menor carga** (no mira distancia) | ✅ | `FifoPickupDeliveryOptimizer`, `fifo` / `none` | Baseline operativo simple |
| **Geoapify VRP** | Route planner externo sobre batch acotado | ✅ | `geoapify` | Techo de calidad (si hay API key) |
| **Nearest neighbor (greedy espacial)** | Por cada pedido READY, asignar al rider **disponible más cercano** al comercio | 🔲 Baseline | Implementar en sim: O(n×r) sin batch global | Baseline “geo intuitivo” |
| **Round Robin** | Rotar riders 1→2→…→R sin mirar distancia ni carga | 🔲 Baseline | Implementar en sim | Baseline equidad mecánica |
| **Random** | Asignación aleatoria válida | 🔲 Sanity | Solo sim | Cota inferior |

### 5.2 Por qué estos baselines aportan

| Baseline | Demuestra |
|----------|-----------|
| **FIFO** | Mejora de **orden y fairness** sin optimización espacial; suele subir \(D_{\text{tot}}\). |
| **Nearest** | Cuánto gana el **batch + costo global** frente a greedy miope (clásico en VRP). |
| **Round Robin** | Costo de **ignorar geografía y carga**; útil como “política naive”. |
| **Local (nuestro)** | Trade-off SLA + distancia + refill + efectivo (reglas de negocio reales). |
| **Geoapify** | Gap vs solver externo (si \(\Delta\) es chico, el local justifica no depender de API). |

### 5.3 Tabla plantilla — algoritmos

_Mismo día sintético: B=5, R=2, λ=8, N=40 corridas._

| Algoritmo | \(\bar{D}_{\text{tot}}\) (km) | \(\bar{T}_{\text{ent}}\) (min) | \(\bar{T}_{\text{esp}}\) (min) | \(\bar{T}_{\text{ocioso}}\) (% turno) | \(N_{\text{día}}\) | p95 \(T_{\text{esp}}\) |
|-----------|-------------------------------|--------------------------------|--------------------------------|--------------------------------------|---------------------|-------------------------|
| Random | | | | | | |
| Round Robin | | | | | | |
| FIFO | | | | | | |
| Nearest | | | | | | |
| **Local (DeliveryPool)** | | | | | | |
| Geoapify | | | | | | |

**Figura recomendada:** radar chart o barras agrupadas con 3–4 KPIs normalizadas (100 = peor baseline).

---

## 6. Comparación frente a “alternativas” del mercado (narrativa)

Para el informe, sin simular PedidosYa/Rappi:

| Alternativa | Qué comparar con simulación | Qué no simular |
|-------------|----------------------------|----------------|
| **Repartidor dedicado por local** | Modelo B vs A (§4) | — |
| **Planilla fija sin optimizar rutas** | FIFO vs Local | — |
| **App de terceros** | Narrativa: comisión 20–35 % vs costo flota medido | No hay API; usar [`modelo-de-costos-informe.md`](./modelo-de-costos-informe.md) §7 |

---

## 7. Implementación en el repo

**Estado:** ✅ implementado (junio 2026)

| Componente | Ubicación |
|------------|-----------|
| Motor de simulación | `api/src/test/.../planning/sim/PlanningDaySimulator.java` |
| Baselines Nearest / Round Robin | `NearestNeighborPickupDeliveryOptimizer`, `RoundRobinPickupDeliveryOptimizer` |
| Benchmark Monte Carlo | `PlanningComparisonBenchmarkTest` (20 corridas × escenarios) |
| Script + reporte | `./scripts/planning-comparison.sh` → [`simulacion-resultados.md`](./simulacion-resultados.md) |

```bash
./scripts/planning-comparison.sh
```

---

## 8. Ejemplo de párrafo de resultados (datos reales, B=5, 2 riders pool)

> Se ejecutaron **20 corridas** por configuración (semilla pseudoaleatoria reproducible). En un pool de **5 comercios** y **2 repartidores** durante **3 h** de pico (\(\lambda = 6\) pedidos/h/comercio), el optimizador **local** redujo los kilómetros totales a **94 km** (media) frente a **106 km** de FIFO (**−11 %**), con **54 entregas** vs **38** y espera en comercio **16 min** vs **41 min**. Nearest y Round Robin se comportaron similar a FIFO en km pero peor en throughput. Detalle completo: [`simulacion-resultados.md`](./simulacion-resultados.md).

---

## 9. Relación con tests ya ejecutados

Los benchmarks de [`nfr-tests-ejecutados.md`](./nfr-tests-ejecutados.md) miden **tiempo de CPU** (¿alcanza el SLA de 3 s?), no calidad logística. Esta simulación responde **otra pregunta**: *¿vale la pena el algoritmo y el pool en km, espera y costo?*

| Pregunta | Documento |
|----------|-----------|
| ¿Es suficientemente rápido? | `nfr-tests-ejecutados.md` |
| ¿Es suficientemente bueno logísticamente? | **Este documento** (simulación KPI) |
| ¿Es justo económicamente para comercios? | `modelo-de-costos-informe.md` |

---

## 10. Checklist para la defensa

- [ ] Definir escenario base (B, R, λ, ventana) y justificarlo con operación real barrial.
- [ ] N ≥ 30 corridas por celda; reportar media ± σ.
- [ ] Tabla modelos (Pool vs Dedicado) + gráfico break-even en B.
- [ ] Tabla algoritmos (≥ FIFO + Local + Nearest; Round Robin opcional).
- [ ] Mencionar limitaciones: Haversine, sin tráfico real, sin Geoapify en todas las celdas.
- [ ] Enlazar costo flota simulado con REQ 7 (horas × tarifa).

---

## 11. Referencias

- Diseño optimizador: [`optimizador.md`](./optimizador.md) §2 (problema FIFO vs solo cercanos), §7.1 (providers).
- FIFO implementado: `FifoPickupDeliveryOptimizer.java`.
- Local implementado: `LocalBatchMatchingOptimizer.java`.
- Modelo económico pool: [`modelo-de-costos-informe.md`](./modelo-de-costos-informe.md).
