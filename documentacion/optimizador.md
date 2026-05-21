# Pre-optimización y asignación automática por pool

Documento de diseño **y referencia del algoritmo implementado** en el backend (`api/.../planning/`, `PoolAutoAssignmentService`). Objetivo: cuando haya **muchos pedidos READY**, no evaluar todas las parejas pedido×rider con routing caro, sino **prefetch acotado → batch rankeado → emparejamiento greedy (o Geoapify) → validación refill → persistencia**.

**Lectura recomendada:** §12 describe el flujo completo tal como corre en código; §4–§8 son políticas y parámetros; §6.8 refill; §7.1 puertos.

**Decisiones de producto vinculadas:** asignación **siempre automática** (`pool-operativa.md`), candidatos solo con **booking en slot actual + available** (`turnos-planificacion.md`), **refill complejo** (`pedidos-y-ventanas.md`), geocode obligatorio (`geocoding.md`). Índice: `guide.md`.

---

## 1. Contexto en DeliveryPool

Según `CONTEXTO_IA.md` y el código actual:

- La **web** hoy puede auto-asignar iterando pedidos `PENDING` y, por cada uno, calculando rutas/scores por rider (Geoapify). Eso escala mal en \(O(\text{pedidos} \times \text{riders})\) llamadas de routing.
- El **backend** es la fuente de verdad de pedidos, negocios y riders; en `TASK.md` la fase **Pools** prevé restricciones por pool (asignación dentro del pool).
- El “route planner” en este proyecto puede implementarse detrás de **`PickupDeliveryOptimizer`** (§7.1): primer adaptador Geoapify, otros proveedores o heurística local.

La pre-optimización propuesta vive **antes** del planner costoso: reduce candidatos y ordena el trabajo sin sustituir la optimalidad global del VRP (eso sigue siendo responsabilidad del planner sobre el batch elegido).

---

## 2. Problema que resolvemos

| Síntoma | Riesgo |
|--------|--------|
| Muchos pedidos `PENDING` | Latencia, timeouts, cuotas de API |
| Re-cálculo frecuente | Thrashing: el batch cambia antes de terminar |
| Solo “los más cercanos” | **Starvation**: pedidos viejos o lejanos nunca entran |
| Solo FIFO | Rutas poco eficientes, KMS altos |

Queremos un **subconjunto acotado** (por tamaño de batch y por tiempo de ventana) con **prioridad compuesta** que mezcle negocio y eficiencia operativa.

---

## 3. Objetivos de diseño

1. **Techo explícito**: máximo \(N\) pedidos por invocación al planner (y opcionalmente máximo \(M\) riders candidatos).
2. **Prioridad por batches**: primero servir batch “urgente / SLA”, luego estándar, etc., sin congelar para siempre los demás.
3. **Sin starvation**: ningún pedido elegible puede quedar indefinidamente fuera solo por distancia o tamaño.
4. **Coherencia con pools**: filtrar por pool/geofence antes de ranking (alineado a PHASE 6 en `TASK.md`).
5. **Observabilidad**: logs/métricas de por qué entró o no un pedido en el batch.

---

## 4. Conceptos: ranking, batches y fairness

### 4.1 Features por pedido (entrada al score)

Valores normalizados (p.ej. en \([0,1]\) o z-score dentro del pool) para comparar manzanas con naranjas:

| Señal | Qué mide | Notas |
|-------|-----------|--------|
| **Edad / espera** | `now - creationDate` (o `estimatedReadyTime`) | Base para anti-starvation |
| **Proximidad** | Distancia haversine o tiempo estimado **pickup** (rider→comercio o depot→comercio) | Barato vs matriz completa cliente final |
| **Tamaño / carga** | `amount`, volumen, o “peso operativo” (slots) | Evita batch solo de pedidos pesados |
| **SLA / urgencia** | `estimatedReadyTime`: retraso (vencido) sube prioridad; tiempo hasta ready baja prioridad leve | `WEIGHT_SLA`; ver §12.11 |
| **Compatibilidad pool** | Dentro de geofence / mismo pool que riders disponibles | Hard filter, no score |

Pedidos sin coordenadas destino pueden usar solo dirección geocodificada async; mientras tanto, **batch degradado** (solo FIFO+edad) o exclusión con métrica “missing_geo”.

### 4.2 Score compuesto (ejemplo)

Un patrón simple y tunable:

\[
\text{score} =
  w_{\text{wait}} \cdot f_{\text{wait}}(\text{edad})
  + w_{\text{prox}} \cdot f_{\text{prox}}(\text{distancia})
  + w_{\text{size}} \cdot f_{\text{size}}(\text{monto/volumen})
  + w_{\text{sla}} \cdot f_{\text{sla}}(\text{deadline restante})
\]

- **Menor score = más urgente** (o invertir y usar “mayor prioridad”; lo importante es ser consistentes en código).
- Pesos \(w_*\) configurables por entorno (YAML / env).

### 4.3 Anti-starvation (obligatorio)

Más allá del score instantáneo, aplicar una o más de estas garantías:

1. **Término de envejecimiento**: \(f_{\text{wait}}\) crece **superlineal** después de un umbral (p.ej. percentil 90 de histórico o minutos fijos).
2. **Cuota por ventana**: en cada batch, reservar \(k\) slots para “top por edad” aunque el score geo sea malo (tipo **reservoir**: 80% mejor score global, 20% más viejos).
3. **Prioridad dinámica**: `effective_priority = base_score - λ * age` con λ calibrado para que a los \(T\) minutos el pedido salte por encima de la mayoría.
4. **Round-robin por negocio** (opcional): tras ordenar, hacer **fair queue** para que un solo comercio no monopolice el batch.

### 4.4 Batches

Definición operativa de batch:

- **Ventana temporal**: pedidos creados en \([t-\Delta, t]\) o “lista actual al tick”.
- **Límite \(N\)**: top \(N\) tras ranking + reglas de fairness.
- **Corte geográfico opcional**: clustering liviano (p.ej. grid geohash / k-means en centroides comercio) para que el planner no mezcle punta norte con punta sur en la misma corrida **si** eso rompe SLA operativo.

**Prioridad entre batches** (orden sugerido):

1. Pedidos con SLA crítico (si existe campo o regla).
2. Pedidos “listos para retiro” si más adelante hay estado pickup explícito.
3. Batch estándar `PENDING` elegible por pool.

---

## 5. Pipeline propuesto (alto nivel)

> **Implementación detallada:** ver **§12**.

```
Pedidos elegibles (READY, pool OK, geo destino OK)
        │
        ▼
   Hard filters (cancelados, sin rider posible, fuera de pool)
        │
        ▼
   Features baratas (edad, montos, coords)
        │
        ▼
   (Opcional) Cluster / bucket geográfico liviano
        │
        ▼
   Ranking compuesto + anti-starvation + cuotas
        │
        ▼
   Selección batch tamaño N (+ diversidad negocio opcional)
        │
        ▼
   Route planner / optimizador (implementación `PickupDeliveryOptimizer`, §7.1) + geometría por calle (`RouteLegGeometryProvider`)
        │
        ▼
   Asignaciones / propuestas → API backend (fuente de verdad)
```

### 5.1 Dos niveles de “planner”

1. **Macro (este doc)**: quién entra al batch y en qué orden aproximado.
2. **Micro (existente/futuro)**: orden de visitas, TSP, restricciones de capacidad rider, etc.

Separar permite cambiar de proveedor de mapas/optimización sin retocar fairness ni refill (§7.1).

---

## 6. Asignación automática en el backend (por pool)

**Decisión de producto / arquitectura:** la asignación automática no debería vivir solo en el cliente web (como hoy con `handleAutoAssignOrders` + Geoapify en el navegador). Conviene centralizarla en el **backend**, que ya concentra reglas de pool, efectivo, radio operativo y validaciones de `assignRider` (`OrderService`).

### 6.1 Condición de disparo (tu criterio)

Se intenta una corrida de asignación cuando, para un mismo **pool**:

1. Existe **al menos un repartidor libre** (ver definición abajo).
2. Existe **al menos un pedido** `PENDING` cuyo negocio pertenece a ese pool (misma semántica que hoy: rider solo compite por pedidos del pool vía `business.pool`).

No hace falta que haya un solo pedido globalmente: basta **pool por pool**. Pools sin riders libres o sin pendientes no ejecutan nada.

### 6.2 Qué significa “repartidor libre” (elegible para asignación)

**Obligatorio (producto):**

- `active == true`, `available == true` (conectado / trabajando).
- **`RiderShiftBooking` vigente** para el slot horario actual + check-in según política (`POOL_ENFORCE_SHIFT_ON_ASSIGN`).
- `cashSettlementBlocked == false`.
- Mismo `pool` que el pedido.
- Pedido con **coords persistidas** (`geocoding.md`).
- Geocerca, efectivo, etc. (`OrderService.assignRider`).

Si la moto no está en turno o no está available → **no se le asigna** (no está trabajando).

**Capacidad:** **refill complejo** con `MAX_ACTIVE_ORDERS_PER_RIDER` > 1 y reglas §6.8 (`pedidos-y-ventanas.md`). No es política “un solo pedido” en MVP.

**Fase 2:** rechazar asignación si ETA nominal excede fin de slot + slack (`turnos-planificacion.md` §4).

### 6.3 Eventos que disparan el intento (preferido vs respaldo)

Para no depender de que un admin pulse “auto-asignar” en la web:

| Evento | Por qué |
|--------|--------|
| **Pedido creado** (`PENDING`) | Aparece trabajo nuevo en el pool; si hay rider libre, emparejar. |
| **Rider pasa a disponible** (`available: true`) | Aparece capacidad en el pool; si hay cola `PENDING`, emparejar. |
| **Pedido entregado / cancelado** (libera rider) | El mismo rider puede tomar otro pedido sin tener que togglear disponibilidad. |

Implementación típica en Spring:

- Tras **commit** de la transacción (para ver datos coherentes): `@TransactionalEventListener(phase = AFTER_COMMIT)` o publicación en cola interna.
- **Scheduler ligero de respaldo** (p.ej. cada 30–60 s) por pool activo: corrige carreras o fallos silenciosos; debe ser barato (consulta recuento pendientes + disponibles antes de llamar al planner).

### 6.4 Concurrencia e idempotencia

- Varios eventos seguidos pueden disparar la misma corrida: usar **debounce por `poolId`** (ventana de unos segundos) o lock distribuido / “singleton por pool” para una ejecución a la vez.
- Cada asignación sigue siendo `assignRider(orderId, riderId)` con validaciones actuales; si otro hilo ya asignó el pedido, la operación falla de forma controlada y se continúa con el siguiente candidato.

### 6.5 Relación con la pre-optimización (secciones 4–5)

Cuando haya muchos pendientes, **no** evaluar todas las parejas pedido×rider contra API de routing cara:

1. Por pool, armar el **subconjunto / batch** de pedidos con ranking + fairness.
2. Para cada pedido del batch (o para el planner global del batch), elegir rider entre los **libres** del mismo pool con score (distancia / carga / anti-starvation).
3. Opcional: una sola llamada VRP por batch en lugar de N rutas sueltas.

La web solo **consulta estado** (pedidos, mapa); la asignación masiva no se dispara desde UI del comercio (§6.7).

### 6.6 Realtime / Supabase

Cuando `TASK.md` migre eventos a Supabase Realtime, el **disparador sigue siendo el backend** al persistir; los clientes solo reflejan el resultado. No reemplazar escrituras ni mover la decisión de asignación al frontend.

### 6.7 UI web al implementar asignación automática

- **Sacar el botón “Asignar pedidos”** del panel (`web/app/page.tsx`): la asignación es **solo backend** por eventos de pool (§6.3); el operador no debería tener que disparar un batch manual salvo soporte.
- **Opcional** conservar un control muy acotado para **administración / soporte**: p.ej. “Forzar re-intento de asignación en este pool” vía endpoint interno o rol `ADMIN`, no como flujo diario del comercio.

### 6.8 Refill con capacidad parcial: reglas concretas y casos borde

El documento **asume refill habilitado** con cupo `MAX_ACTIVE_ORDERS_PER_RIDER > 1` y umbrales estrictos. La alternativa **ronda estricta** (no sumar trabajo hasta vaciar activos) equivale en la práctica a `MAX_ACTIVE = 1` y/o bloqueos explícitos sin inserción.

Política objetivo (alineada a la recomendación del equipo): **refill permitido**, pero **conservador**: los pedidos que ya están en manos del rider tienen prioridad de compromiso; un nuevo `PENDING` solo entra si el costo marginal es **casi nulo** en distancia/tiempo y no puede convertirse en un túnel infinito de “siempre hay uno más” que retrasa entregas viejas.

#### 6.8.1 Inventario fijo vs nuevo trabajo

- **Congelado (no se negocia en el refill):** todo pedido del rider en estados **`ASSIGNED`** o **`IN_TRAVEL`**. El refill **no** debe **des-asignar**, **reordenar la cola de negocio** ni sustituir compromisos ya persistidos salvo flujo explícito de excepción (cancelación cliente, imposibilidad operativa, soporte humano).
- **Candidato:** pedidos **`PENDING`** elegibles por pool que cumplen filtros duros (geocerca, efectivo, rider mismo pool, cupo `activos < MAX_ACTIVE`).
- **Decisión del refill:** solo “¿este `PENDING` entra **además** del inventario fijo?” — nunca “¿reemplazamos un asignado?”.

#### 6.8.2 Cupo y orden conceptual (sin solver global)

Para evaluar inserción sin VRP completo, mantener un **plan nominal** por rider (lista ordenada de **paradas**: pickups de comercio → entregas a cliente, derivada del estado actual). Los pedidos ya asignados generan **segmentos** obligatorios (al menos: ir al comercio antes de entregar ese pedido). El refill propone **una posición de inserción** para el nuevo pickup (y más tarde la entrega asociada); si la mejor inserción viola umbrales, **no hay refill** para ese par rider–pedido.

#### 6.8.3 Desvío casi nulo (gates duros)

Definir umbrales configurables (§8), aplicados **en cadena** (todos los que correspondan):

1. **Distancia / tiempo incremental:** comparar haversine entre la polilínea nominal **antes** y **después** de insertar el pickup en la mejor ranura. Rechazar si \(\Delta\) metros **>** `ASSIGN_INSERT_MAX_DETOUR_METERS`, o si \(\Delta t = \lceil \Delta / v_{\text{nom}} \rceil\) segundos **>** `ASSIGN_INSERT_MAX_EXTRA_SECONDS` (\(v_{\text{nom}} \approx 8\) m/s en `RefillGateEvaluator`), o si la distancia perpendicular al corredor **>** `ASSIGN_INSERT_MAX_PERPENDICULAR_METERS`. Motivo de rechazo unificado: `detour_perp_or_time`. Si el pedido asignado más viejo supera `ASSIGNED_SLA_SLACK_MINUTES`, los umbrales de metros y segundos se endurecen (÷3).
2. **Proximidad al segmento actual:** el comercio del nuevo pedido debe caer **cerca** del camino ya implícito (p.ej. distancia punto–segmento desde posición actual del rider o próximo tramo comercio→cliente **≤** `ASSIGN_INSERT_MAX_PERPENDICULAR_METERS`).
3. **Cap:** no más de `REFILL_MAX_CHAIN` nuevas asignaciones “por oleada” sin que el rider complete al menos una **entrega** (`DELIVERED`), para cortar espiral de pickups sucesivos (config).

Un **`RouteLegGeometryProvider`** (§7.1) puede validar el \(\Delta\) real por calle (§6.9); el gate principal puede ser haversine + límites estrictos para no martillar cuotas.

#### 6.8.4 Inanición de las entregas “de la tanda anterior”

Riesgo: refills constantes cargan pickups nuevos “baratos” y el rider **nunca encadena** hacia los domicilios de pedidos que lleva horas `ASSIGNED`, deteriorando SLA y experiencia.

Contramedidas (combinables):

1. **Ventana de quiet refill desde último avance de entrega:** tras cada `DELIVERED`, sí permitir refill agresivo dentro del umbral; si han pasado \(T\) minutos desde la última entrega y el rider sigue con **más de un** pickup pendiente sin haber avanzado entregas, **endurecer** umbrales (multiplicador) o **bloquear** refill hasta próxima entrega / hasta que quede un solo activo.
2. **Presupuesto de retraso acumulado:** cada pedido `ASSIGNED` lleva un **presupuesto de minutos** desde `assigned_date` o desde `estimated_ready_time`; si insertar el nuevo pickup aumenta el ETA nominal del pedido más viejo más allá de ese presupuesto, **no refill**.
3. **Prioridad por antigüedad del compromiso:** los pedidos ya asignados pesan en la función de costo; el refill solo se acepta si el pedido más “rezagado” sigue dentro de SLA.
4. **Límite de frecuencia:** `REFILL_MIN_SECONDS_BETWEEN_NEW_ASSIGNMENTS_TO_RIDER` para evitar tormentas de eventos STOMP/API.
5. **Fairness global** (§4.3): cuotas por edad entre `PENDING` siguen vigentes; el refill no debe monopolizar riders “de paso” si hay cola vieja en otro lado — eso es responsabilidad del **macro** batch + del rider elegido.

#### 6.8.5 Casos borde explícitos

| Caso | Tratamiento sugerido |
|------|---------------------|
| Rider sin ubicación fresca | No usar refill por proximidad dinámica; fallback a haversine negocio–negocio o esperar `PATCH` ubicación; no inflar confianza en insert. |
| Nuevo pedido listo más tarde (`estimated_ready_time`) | Si `ASSIGN_REQUIRE_READY_WINDOW`, no refill hasta ventana compatible con parada en el plan nominal. |
| Un activo en efectivo near limit | Re-validar `assignRider` cash antes de refill. |
| Cancelación / imposibilidad de un activo | Libera cupo; siguiente corrida puede refill; no rebalancear automáticamente el resto sin política explícita. |
| Dos pedidos mismo comercio | Inserción puede colapsar pickups; aún así aplicar \(\Delta\) sobre el plan nominal. |
| Rider `IN_TRAVEL` con paquete a bordo | Insertar pickup **antes** de la próxima entrega puede ser inválido operativamente; regla de negocio: solo refill de pickup si el nuevo comercio es **antes** del cliente actual en la ruta o no contradice “pickup antes de deliver” por pedido. |
| Concurrencia dos refills | Lock por rider o por pool + idempotencia en `assignRider` (§6.4). |
| Geocerca pool | Nuevo comercio y destino deben seguir pasando `assertCoordinatesInsidePoolGeofence`. |

#### 6.8.6 Observabilidad

Registrar por decisión: rider id, pedidos activos ids, candidato `PENDING` id, \(\Delta\) estimado, umbral usado, motivo de rechazo (“detour”, “SLA assigned backlog”, “frequency cap”). Sin esto no se puede auditar inanición ni tuning.

### 6.9 Ejemplo de proveedor externo: Geoapify (routing + route planner)

Las capacidades que siguen son **referencia de implementación**, no un acoplamiento obligatorio: el backend debería hablar con ellas solo a través de las **interfaces** descritas en **§7.1**. Geoapify encaja como primer adaptador porque ya lo usan web/mobile (tiles, routing).

Geoapify expone **dos capas distintas**; ambas pueden convivir con `optimizador.md`, pero con **roles diferentes**:

| Capa | Endpoint / uso | Encaje con §4–5 y refill |
|------|------------------|---------------------------|
| **Routing API** | GET waypoints ordenados → geometría y tiempos por calle | Valida \(\Delta\) de desvío (§6.8.3), dibuja ruta en app, costo bajo por consulta acotada. |
| **Route Planner API** | `POST https://api.geoapify.com/v1/routeplanner` body JSON: `agents`, `locations`, `jobs` y/o **`shipments`** (pickup + delivery), `mode`, opciones `traffic`, `avoid`, etc. | Resuelve variantes **TSP / CVRP / VRPTW / PDPTW** (pickup–delivery con ventanas) sobre el **subconjunto** que ya pasó el pre-filtro. |

**Modelado DeliveryPool en Route Planner (macro-batch):**

- Cada **rider** ≈ un **`agent`** (`start_location` = posición actual o hub simbólico, `time_windows` / `breaks` si aplica jornada).
- Cada **pedido** ≈ un **`shipment`**: `pickup` en coordenadas del comercio, `delivery` en destino, `pickup.time_windows` / `delivery.time_windows` mapeables desde `estimated_ready_time` y SLA (tiempos **relativos en segundos** respecto al ancla del día — hay que fijar el mismo origen temporal para todos).
- **Capacidad discreta:** `shipment.amount` + límites en agente según doc (**pickup_capacity** / **delivery_capacity** para bultos; revisar semántica “dos contenedores” en Geoapify para no contradecir el modelo real del rider).
- **`priority`:** pedidos más viejos o SLA crítico → mayor prioridad, alineado a fairness §4.3.

Esto encaja con la propuesta del doc: el backend **no** manda todos los `PENDING` del pool; arma un **batch \(N\)** (§4–5) y ese conjunto entra al planner **o** se parte por rider tras scores.

**Refill (§6.8) y Route Planner — encaje fino:**

1. **Congelar “a quién” está asignado:** la propia doc de Geoapify describe **modificar un plan** dando a cada agent un **id en `capabilities`** y poniendo ese mismo valor en **`requirements`** de los trabajos que **ya están asignados** a ese rider (“Modifying the Execution Plan”). Así los envíos vigentes **no saltan a otro agent** al reoptimizar cuando se agrega un `shipment` nuevo.
2. **Congelar “orden” y no retrabar entregas viejas:** el planner **sigue pudiendo reordenar paradas dentro del mismo agente** salvo que lo ate **time_windows** muy ajustados, prioridades, o duraciones. Por eso §6.8 sigue siendo obligatorio: tras una respuesta del API hay que **validar** contra `ASSIGN_INSERT_*`, `ASSIGNED_SLA_SLACK_*`, anti-inanición (§6.8.4); si falla, **no persistir** la asignación del nuevo pedido (o no usar planner para ese paso).
3. **Refill barato y conservador (recomendado en primera iteración):** evaluar inserción con **haversine / pocas llamadas Routing**; usar **Route Planner solo** en corridas menos frecuentes (batch inicial, recomputo cada \(k\) minutos con debounce) para no disparar costo ni latencia en cada evento STOMP.
4. **Geometría:** la respuesta del Route Planner da **orden de waypoints** y tiempos; la **polyline** sigue viniendo de encadenar la **Routing API** sobre esa secuencia (lo indican en sus ejemplos).

**Limitaciones a tener en cuenta**

- Tareas grandes = más latencia y consumo de cuota; por eso **`PLANNER_BATCH_MAX`** y **`PLANNER_MAX_ROUTING_CALLS`** (§8).
- Reglas de negocio muy específicas (efectivo, radio pool, `REFILL_MAX_CHAIN`) **no son nativas** del JSON: el backend las aplica **antes** (filtrar candidatos) y **después** (validar salida).
- **VRP en Geoapify ≠ fairness global entre pools** ni anti-starvation entre batches: eso sigue siendo **capa propia** (§4–6).

**Conclusión:** El patrón **pre-filtro → optimizador externo (si hay adaptador) → validadores refill §6.8 → persistencia** encaja con cualquier proveedor que implemente §7.1. Geoapify sirve como **adaptador de referencia** para routing + `POST /v1/routeplanner`.

---

## 7. Dónde implementarlo (recomendación)

Alineado a reglas globales de `TASK.md` (**no mover lógica crítica solo al frontend**):

| Fase | Ubicación sugerida |
|------|---------------------|
| Corto plazo (prototipo) | Servicio en backend `PoolAutoAssignmentService` (o `PlanningPrefetchService`) invocado desde listeners post-commit + scheduler |
| Producción | Capa de dominio junto a `OrderService` / `PoolService`; credenciales del route planner solo en servidor |

La web **no** expone acción masiva de asignación al comercio día a día; opcional solo **reintento admin/soporte** (§6.7).

### 7.1 Interfaces de planificación y anti-lock-in de proveedor

**Objetivo:** que dominio y casos de uso (`PoolAutoAssignmentService`, refill, pre-filtro) dependan de **contratos Java estables**, no de URLs ni JSON de Geoapify, Google, Mapbox, OSRM u otro.

Propuesta de separación (nombres orientativos):

| Interfaz (puerto) | Responsabilidad | Notas |
|-------------------|-----------------|--------|
| **`TravelCostsEstimator`** | Dados pares o matriz reducida de nodos → distancia y/o duración estimada (calle o aproximación). | Implementaciones: Geoapify Matrix/Routing, [Google Distance Matrix](https://developers.google.com/maps/documentation/distance-matrix), Haversine local (tests o fallback barato). |
| **`RouteLegGeometryProvider`** | Secuencia ordenada de coordenadas → geometría para mapa (opcional en la decisión de asignación). | Geoapify Routing, Google Directions, OSRM, etc. |
| **`PickupDeliveryOptimizer`** | Entrada **normalizada del dominio** (repartidores con posición/cupo, pedidos como par pickup→delivery con ventanas y prioridades, vínculos “ya asignado a rider X”) → salida **neutral** (stop lists + métricas). | Geoapify Route Planner, [Google Route Optimization API](https://developers.google.com/maps/documentation/routeoptimization), OR-Tools detrás de un adaptador propio, o implementación **NoOp** que solo devuelve el orden FIFO para pruebas. |

**Contratos internos:** el dominio arma DTO propios (`PlanningStop`, `PlanningShipment`, `PlanningAgent`, …) y cada adaptador **traduce** hacia el formato del proveedor y **mapea** la respuesta de vuelta. Así cambiar de Geoapify a Google es sustituir beans `@Bean PickupDeliveryOptimizer` sin tocar reglas de §6.8.

**Configuración:** variable tipo `PLANNING_TRAVEL_COST_PROVIDER=geoapify|google|local` y `PLANNING_OPTIMIZER_PROVIDER=geoapify|google|none` (u otro esquema equivalente); credenciales por proveedor en variables de entorno separadas.

**Tests:** implementación `TravelCostsEstimator` fija (matriz precargada) + `PickupDeliveryOptimizer` determinístico para validar refill y fairness sin red.

---

## 8. Parámetros de configuración sugeridos

| Parámetro | Ejemplo | Efecto |
|-----------|---------|--------|
| `PLANNER_BATCH_MAX` | 25 | Tamaño máximo del subconjunto asignado por corrida |
| `PLANNER_PREFETCH_EXTRA` | 50 | Candidatos extra para rankear (además del batch + fairness) |
| `PLANNER_PREFETCH_BURST_MAX` | 100 | Si READY > prefetch base, suma hasta este tope extra por corrida |
| `PLANNER_MAX_ROUTING_CALLS` | 200 | Techo de llamadas routing por corrida |
| `WEIGHT_WAIT`, `WEIGHT_PROX`, `WEIGHT_SLA`, … | tunables | Balance edad / distancia / urgencia ready |
| `ASSIGN_READY_WINDOW_MINUTES_BEFORE` | 5 | Con `ASSIGN_REQUIRE_READY_WINDOW`, no asignar antes |
| `REFILL_ROUTING_CONFIRM_RATIO` | 0.85 | Confirmar refill con routing si Δ haversine > ratio×umbral (0=off) |
| `PLANNER_PREFETCH_URGENT_SLOTS` | 8 | Cupo en prefetch para READY con `estimatedReadyTime` vencido |
| `PLANNER_PREFETCH_STARVATION_SLOTS` | 5 | Cupo en prefetch para pedidos muy antiguos |
| `PLANNING_CLUSTER_ENABLED` | true | Clustering por grilla antes del ranker |
| `PLANNING_CLUSTER_CELL_DEGREES` | 0.01 | Tamaño de celda (~1 km) |
| `SAME_BUSINESS_DISCOUNT_METERS` | 1500 | Descuento en matriz si mismo comercio ya en plan |
| `PLANNER_BATCH_MAX_GEOAPIFY` | 18 | Tope de batch con Route Planner |
| `MATRIX_ROUTING_DOUBT_RATIO` | 0.85 | Umbral para confirmar celda con routing |
| `NOMINAL_SPEED_PEAK_MPS` / `OFFPEAK` | 6 / 9 | Velocidad para ETA/refill por franja |
| `PEAK_TRAFFIC_HOUR_START` / `END` | 11 / 15 | Franja horaria pico |
| `STARVATION_MINUTES` | 45 | Umbral donde dispara boost fuerte |
| `FAIRNESS_RESERVED_SLOTS` | 5 | Slots para top-edad |
| `POOL_STRICT` | true | Excluye pedidos fuera de pool riders activos |
| `AUTO_ASSIGN_ENABLED` | true/false | Kill switch por entorno |
| `AUTO_ASSIGN_DEBOUNCE_MS` | 2000 | Anti-thrash por pool tras ráfaga de eventos |
| `MAX_ACTIVE_ORDERS_PER_RIDER` | 1 o N | Cupo de pedidos activos por rider; política ronda vs refill en §6.8 |
| `ASSIGN_INSERT_MAX_DETOUR_METERS` | 400–800 | Máx. metros extra en la ruta nominal al insertar pickup refill |
| `ASSIGN_INSERT_MAX_EXTRA_SECONDS` | 120–300 | Máx. tiempo extra estimado (si se usa ETA en gate) |
| `ASSIGN_INSERT_MAX_PERPENDICULAR_METERS` | 150–400 | Máx. distancia del nuevo comercio al “corredor” del plan actual |
| `ASSIGN_REQUIRE_READY_WINDOW` | true/false | Coherencia de `estimated_ready_time` al sumar pedidos |
| `REFILL_MAX_CHAIN` | 1–2 | Máx. refills seguidos sin completar una entrega intermedia |
| `REFILL_MIN_SECONDS_BETWEEN_NEW_ASSIGNMENTS_TO_RIDER` | 30–120 | Anti-tormenta de asignaciones al mismo rider |
| `REFILL_SLA_BACKLOG_MINUTES` | p.ej. 20 | Tras X min sin entrega con >1 activo, endurecer o bloquear refill |
| `ASSIGNED_SLA_SLACK_MINUTES` | p.ej. 15 | Margen máximo de retraso nominal permitido al pedido asignado más viejo |
| `PLANNING_TRAVEL_COST_PROVIDER` | `geoapify`, `google`, `local`, … | Implementación de `TravelCostsEstimator` (§7.1) |
| `PLANNING_OPTIMIZER_PROVIDER` | `geoapify`, `google`, `none`, … | Implementación de `PickupDeliveryOptimizer`; `none` = solo heurística local + routing |

---

## 9. Métricas y pruebas

- **Distribución de espera** (p50/p95) por pedido antes de asignación.
- **Tasa de exclusión**: % pedidos que pasaron \(T\) minutos sin entrar a ningún batch (debe tender a 0).
- **Costo routing**: llamadas API / segundo y por corrida.
- **Tests unitarios**: datasets sintéticos con 1 pedido viejo lejano + muchos nuevos cercanos → el viejo debe entrar bajo política declarada.

---

## 10. Fuera de alcance (por ahora)

- Solver **propio** VRP embebido (OR-Tools local, etc.) — opcional como **otra implementación** de `PickupDeliveryOptimizer` (§7.1), no como única vía.
- Predicción ML de tiempos; puede reemplazar \(f_{\text{prox}}\) más adelante.
- Re-optimización online cada movimiento del rider (requiere debounce y estado incremental).

---

## 11. Próximos pasos acordados en revisión

1. Definir **interfaces §7.1** y primer adaptador (p.ej. Geoapify); plan de segundo proveedor (Google u otro) solo cambiando config y bean.
2. Confirmar campos disponibles en `Order` (coords, `estimatedReadyTime`, pool).
3. Elegir política anti-starvation inicial (**cuota por edad + λ de envejecimiento** suele ser suficiente).
4. Implementar política **§6.8–6.9** (refill + validadores + observabilidad); optimización externa detrás de `PickupDeliveryOptimizer`.
5. Implementar **`PoolAutoAssignmentService`** (o nombre acordado): listeners tras crear pedido / rider disponible / entrega + scheduler de respaldo.
6. **Quitar el botón “Asignar pedidos”** del front (`web/app/page.tsx`); asignación solo por backend (§6.7).

---

## 12. Algoritmo implementado (referencia única)

Esta sección describe **exactamente** lo que hace el código hoy. Clases principales: `PoolAutoAssignmentService`, `PoolPlanningContextBuilder`, `PlanningBatchRanker`, `LocalGreedyPickupDeliveryOptimizer`, `RefillGateEvaluator`, `PlanningProposalPostProcessor`, `ConfigurablePickupDeliveryOptimizer`.

### 12.1 Disparo de una corrida

Por cada `poolId`:

1. **Lock** exclusivo (`PoolAssignmentLock`) + **debounce** (`PoolAssignmentDebouncer`) tras eventos (pedido READY, rider disponible, entrega) y **scheduler** de respaldo (~60 s).
2. Si `AUTO_ASSIGN_ENABLED=false` → no-op.
3. Condición: al menos un pedido **READY** con destino geocodificado y al menos un rider **elegible** (`RiderAssignmentEligibilityService`: `active`, `available`, mismo pool, sin bloqueo de efectivo; si `POOL_ENFORCE_SHIFT_ON_ASSIGN`, booking con check-in en slot actual).

La web **no** dispara asignación masiva; opcional `POST /pools/{id}/planning/run` (ADMIN).

### 12.2 Prefetch de candidatos READY

```
fetchLimit = batchMax + fairnessReserved + prefetchExtra
si count(READY en pool) > fetchLimit:
    fetchLimit = min(count, fetchLimit + min(count - fetchLimit, prefetchBurstMax))
```

- Consulta: `OrderJpaDao.findReadyByPoolId` orden **FIFO por `creationDate`** (más antiguos primero).
- Hidratación de coords de negocio/destino si faltan (`PlanningCoordinatesHydrationService`).
- **Importante:** el ranker solo ve este subconjunto; el burst evita que, con colas largas, solo entren los primeros ~78 pedidos al ranking mientras el resto espera sin competir.

### 12.3 Construcción de agentes (riders)

Por cada rider elegible:

- **GPS** reciente (`RiderPlanningCoordinates`) o legacy si `trustLegacyRiderCoordinatesWithoutTimestamp`.
- **Posición de planificación** (`latitude`/`longitude` del snapshot): `resolveEffectiveStartLatLon` — si hay `IN_TRAVEL`, ancla en destino de ese pedido; si no, último `ASSIGNED` con destino; si no, GPS.
- **Plan activo congelado:** lista `PlanningActiveLeg` por pedidos `ASSIGNED`/`IN_TRAVEL` (pickup/entrega, `assignedAt`).
- **Slot:** fin de turno + slack para gate `shift_end_exceeded`.

Riders sin coordenadas utilizables **no** entran al optimizador.

### 12.4 Macro: batch (`PlanningBatchRanker`)

Entrada: hasta `fetchCap = batchMax + fairnessReserved + prefetchExtra` pedidos (los ya prefetchados), riders del pool.

**Score compuesto** (menor `rankKey` = más prioritario):

```
ageMin = minutos desde creationDate
starvationBoost = si ageMin > STARVATION_MINUTES: λ * (ageMin - umbral)²
minDist = haversine mínimo pickup → cualquier rider (posición de planificación)
amtNorm = amount / max(amount en pool)

rankKey = WEIGHT_PROX * minDist
        - WEIGHT_WAIT * ageMin
        - starvationBoost
        + WEIGHT_SIZE * amtNorm
```

**Selección del batch** (tamaño ≤ `PLANNER_BATCH_MAX`):

1. **Cuota fairness:** los primeros `FAIRNESS_RESERVED_SLOTS` por orden FIFO de la ventana prefetch (más viejos) entran sí o sí.
2. Recorrer el resto ordenado por `rankKey`, respetando `maxOrdersPerBusinessInBatch` (diversidad por comercio).
3. Devolver el batch ordenado por `rankKey`.

### 12.5 Micro: emparejamiento por costo mínimo (`PLANNING_OPTIMIZER_PROVIDER=local`, default)

Implementado en `LocalBatchMatchingOptimizer` (alias `LocalGreedyPickupDeliveryOptimizer`).

**Rondas** hasta agotar batch, cupo o presupuesto routing:

1. Construir matriz **riders × pedidos no asignados** (`PlanningReducedCostMatrix`): celda = costo infinito si sin cupo, refill/assignment rechazado, o sin presupuesto routing.
2. Costo factible = `PlanningAssignmentCost` (posición nominal → pickup → destino) + `LOAD_PENALTY_METERS × activos`.
3. Resolver **emparejamiento bipartito de costo mínimo** (`BatchMinCostMatcher`, algoritmo húngaro): como mucho **una asignación por rider por ronda**.
4. Aplicar matches, **simular** posición nominal (destino del pedido) y `PlanningActiveLeg` para la siguiente ronda.

Ventaja frente al greedy secuencial: el primer pedido del batch no “reserva” al mejor rider para todo el resto en la misma ronda.

### 12.6 Alternativas de optimizador

| Provider | Comportamiento |
|----------|----------------|
| `local` (default) | Greedy §12.5 |
| `fifo` / `none` | Batch rankeado; rider con menor carga, sin distancia |
| `geoapify` | `POST /v1/routeplanner` sobre el batch; fallback a greedy si falla o sin API key |
| `google` | Alias de `local` (sin adaptador Google Route Optimization aún) |

Tras cualquier provider: **`PlanningProposalPostProcessor`** revalida cupo, refill y deduplica.

### 12.7 Validación refill (`RefillGateEvaluator`)

Orden típico de rechazo:

| Código | Condición |
|--------|-----------|
| `shift_end_exceeded` | ETA nominal fin de ruta (activos + candidato) > fin slot + slack |
| `stale_gps` | Sin GPS fresco para refill dinámico |
| `refill_max_chain` | Refills desde última entrega ≥ `REFILL_MAX_CHAIN` |
| `refill_frequency_cap` | Segundos desde última asignación < mínimo |
| `sla_backlog_block_refill` | >1 activo y minutos sin entrega ≥ `REFILL_SLA_BACKLOG_MINUTES` |
| `incomplete_active_geo` | Falta geo en activos |
| `nominal_route_degenerate` | Polilínea inválida |
| `detour_perp_or_time` | Δ metros, Δ segundos o perpendicular fuera de umbral |

Asignación inicial (rider libre) solo aplica gates de §12.7 que aplican a `evaluateAssignment` (hoy: fin de turno).

### 12.8 Persistencia

Por cada propuesta aceptada: `OrderService.assignRider(orderId, riderId)` (valida geocerca, efectivo, pool, turno, etc.). Fallos concurrentes se registran y se continúa.

Métricas: `PlanningMetricsService` loguea `planning_metrics` (batch, propuestas, p50/p95 espera READY).

### 12.9 Diagrama de flujo

```mermaid
flowchart TD
  E[Evento / scheduler] --> D[Debounce + lock por pool]
  D --> F[Prefetch READY dinámico]
  F --> C[ContextBuilder: agents + shipments + planes activos]
  C --> B[PlanningBatchRanker → batch ≤ N]
  B --> O{PLANNING_OPTIMIZER_PROVIDER}
  O -->|local| G[Greedy + simulación posición/plan]
  O -->|geoapify| GP[Route Planner API]
  O -->|fifo| FIFO[Carga mínima]
  GP --> G
  GP --> P
  G --> P[PlanningProposalPostProcessor]
  FIFO --> P
  P --> A[assignRider por propuesta]
```

### 12.11 Urgencia por `estimatedReadyTime` (SLA operativo del local)

En `PlanningBatchRanker`:

```
minutesToReady = minutos(now → estimatedReadyTime)
slaTerm = si vencido:  WEIGHT_SLA × (-minutesToReady)
          si no:        -WEIGHT_SLA × minutesToReady × 0.25
rankKey -= slaTerm
```

Si `ASSIGN_REQUIRE_READY_WINDOW=true`, los pedidos con `now` anterior a `estimatedReadyTime - ASSIGN_READY_WINDOW_MINUTES_BEFORE` **no entran** al pool rankeado (`ready_window_not_open` en asignación).

### 12.12 Matriz de costos reducida

`PlanningReducedCostMatrix` arma la matriz de una ronda con **caché** por `(riderId, orderId, posición nominal)` y respeta `PLANNER_MAX_ROUTING_CALLS` cuando el estimator cuenta cuota (`countsTowardRoutingBudget`).

### 12.13 Refill con confirmación routing (casos límite)

Si `REFILL_ROUTING_CONFIRM_RATIO > 0` (default `0.85`) y el estimator es `GeoapifyRoutingTravelCostsEstimator`, cuando el desvío haversine está entre `ratio×umbral` y el umbral, se **recalcula Δ** sumando tramos con routing por calle antes de aceptar/rechazar.

Con `PLANNING_TRAVEL_COST_PROVIDER=local` (haversine) no se hacen llamadas extra.

### 12.14 Geoapify: validación estricta

Tras `POST /v1/routeplanner`, `GeoapifyStrictProposalValidator`:

1. Descarta propuestas cuyo `orderId` **no** está en el batch de la corrida.
2. Reaplica `evaluateAssignment` / `evaluateRefill` con planes activos reales.
3. Pasa por `PlanningProposalPostProcessor` (cupo, deduplicación).

Motivos de log: `not_in_batch`, `unknown_agent_or_shipment`, códigos refill estándar.

### 12.15 Limitaciones conocidas

- Emparejamiento por rondas + húngaro sigue siendo **heurístico** (no VRP global); Geoapify aporta VRP solo en el subconjunto batch.
- Refill por defecto: **haversine**; confirmación routing solo en celdas dudosas con estimator Geoapify.
- Cola READY muy grande puede seguir dejando pedidos fuera del prefetch (mitigado con slots urgentes/starvation).
- Re-optimización online al mover GPS: no implementada.
- Transacción atómica del batch completo: no (cada `assignRider` es independiente).

---

## 13. Mejoras operativas (prioridad 1–10)

### 13.1 Observabilidad

- `PlanningMetricsService` guarda la **última corrida** por pool (`PlanningRunReport`).
- API: `GET /api/pools/{id}/planning/metrics` (requiere ver roster del pool).
- Incluye: rechazos en matriz (`matrix_infeasible_reasons`), fallos al persistir (`assign_failure_reasons`), cluster, p50/p95 espera, fallback Geoapify.

### 13.2 Prefetch inteligente

`PlanningPrefetchSelector`: mezcla FIFO + pedidos con `estimatedReadyTime` vencido + antigüedad > `STARVATION_MINUTES`, hasta `fetchLimit` (`PLANNER_PREFETCH_URGENT_SLOTS`, `PLANNER_PREFETCH_STARVATION_SLOTS`).

### 13.3 Pre-filtro en matriz

`PlanningPairEligibilityChecker` marca celda infinita antes del matching: `cash_limit`, `operation_radius`, `geofence_pickup`, `geofence_destination` (disco del pool).

### 13.4 Clustering geográfico

Si `PLANNING_CLUSTER_ENABLED` y hay más candidatos que el batch: `PlanningGeoClusterer` elige celda de grilla (`PLANNING_CLUSTER_CELL_DEGREES`) con más pedidos y riders cercanos; el ranker opera solo sobre ese subconjunto.

### 13.5 Geoapify en producción

- `PLANNER_BATCH_MAX_GEOAPIFY` (default 18) limita el batch enviado al Route Planner.
- `PoolAutoAssignmentService.effectiveBatchMax()` aplica el tope cuando `PLANNING_OPTIMIZER_PROVIDER=geoapify`.
- Activar: `PLANNING_OPTIMIZER_PROVIDER=geoapify`, `PLANNING_TRAVEL_COST_PROVIDER=geoapify`, `GEOAPIFY_API_KEY`.

### 13.6 Colapso mismo comercio

Si el rider ya tiene un `PlanningActiveLeg` del mismo `businessId`, el costo en matriz resta `SAME_BUSINESS_DISCOUNT_METERS` (default 1500 m).

### 13.7 Reglas IN_TRAVEL en refill

Si hay leg `inTravel`, el nuevo pickup debe estar **en el camino** hacia la entrega activa (`in_travel_pickup_invalid` si no).

### 13.8 Velocidad nominal por franja

`PlanningNominalSpeed`: horas `[PEAK_TRAFFIC_HOUR_START, PEAK_TRAFFIC_HOUR_END)` usan `NOMINAL_SPEED_PEAK_MPS` (default 6 m/s); resto `NOMINAL_SPEED_OFFPEAK_MPS` (9 m/s). Aplica a refill Δ segundos y `shift_end_exceeded`.

### 13.9 Refill: pickup + entrega del candidato

Al evaluar inserción, la polilínea extendida incluye **pickup y destino** del pedido candidato antes de continuar el plan nominal (Δ metros y Δ segundos más realistas).

### 13.10 Matriz: haversine en bloque + routing dudoso

1. Costo base = haversine (posición → pickup → destino) para todas las celdas.
2. Si el estimator cuenta cuota y el costo haversine supera `MATRIX_ROUTING_DOUBT_RATIO × LOAD_PENALTY`, se confirma con routing (Geoapify).
3. Caché por `(riderId, orderId, posición nominal)` dentro de la ronda.

---

*Última actualización: §13 mejoras operativas 1–10; §12 algoritmo base.*
