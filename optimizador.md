# Pre-optimización y subconjunto para el route planner

Documento de diseño para revisión. Objetivo: cuando haya **muchos pedidos pendientes**, no enviar el universo completo al **route planner** (ni disparar routing punto a punto para todas las combinaciones), sino aplicar una **capa de pre-filtrado y ranking** que arme **batches** priorizados y justos, y solo ese subconjunto (o esa estructura reducida) al planner.

---

## 1. Contexto en DeliveryPool

Según `CONTEXTO_IA.md` y el código actual:

- La **web** hoy puede auto-asignar iterando pedidos `PENDING` y, por cada uno, calculando rutas/scores por rider (Geoapify). Eso escala mal en \(O(\text{pedidos} \times \text{riders})\) llamadas de routing.
- El **backend** es la fuente de verdad de pedidos, negocios y riders; en `TASK.md` la fase **Pools** prevé restricciones por pool (asignación dentro del pool).
- El “route planner” en este proyecto puede interpretarse como: **servicio externo de routing** (Geoapify u otro), un futuro **solver VRP/TSP**, o ambos en cadena.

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
| **SLA explícito** | Ventana prometida, “ready by”, prioridad de negocio | Opcional si existe en modelo |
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

```
Pedidos elegibles (PENDING, pool OK, geo OK)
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
   Route planner (VRP o secuencia de legs Geoapify)
        │
        ▼
   Asignaciones / propuestas → API backend (fuente de verdad)
```

### 5.1 Dos niveles de “planner”

1. **Macro (este doc)**: quién entra al batch y en qué orden aproximado.
2. **Micro (existente/futuro)**: orden de visitas, TSP, restricciones de capacidad rider, etc.

Separar permite cambiar Geoapify por otro motor sin retocar fairness.

---

## 6. Asignación automática en el backend (por pool)

**Decisión de producto / arquitectura:** la asignación automática no debería vivir solo en el cliente web (como hoy con `handleAutoAssignOrders` + Geoapify en el navegador). Conviene centralizarla en el **backend**, que ya concentra reglas de pool, efectivo, radio operativo y validaciones de `assignRider` (`OrderService`).

### 6.1 Condición de disparo (tu criterio)

Se intenta una corrida de asignación cuando, para un mismo **pool**:

1. Existe **al menos un repartidor libre** (ver definición abajo).
2. Existe **al menos un pedido** `PENDING` cuyo negocio pertenece a ese pool (misma semántica que hoy: rider solo compite por pedidos del pool vía `business.pool`).

No hace falta que haya un solo pedido globalmente: basta **pool por pool**. Pools sin riders libres o sin pendientes no ejecutan nada.

### 6.2 Qué significa “repartidor libre”

Mínimo alineado al código actual:

- `active == true`, `available == true`.
- `cashSettlementBlocked == false`.
- Mismo `pool` que el pedido a asignar.
- Reglas ya existentes en asignación: radio operativo rider↔comercio cuando hay coords, límite de efectivo para pedidos `CASH`, etc.

**Capacidad (recomendado explícitar):** definir si “libre” significa *sin ningún pedido activo* (`ASSIGNED` / `IN_TRAVEL`) o permitir **varios simultáneos** con un tope por rider. La UI histórica penalizaba **carga** (más pedidos asignados ⇒ peor score); el backend debería tener la misma política en configuración (`MAX_ACTIVE_ORDERS_PER_RIDER` o similar) para no asignar de más.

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

Cuando haya muchos pendientes, **no** evaluar todas las parejas pedido×rider contra Geoapify:

1. Por pool, armar el **subconjunto / batch** de pedidos con ranking + fairness.
2. Para cada pedido del batch (o para el planner global del batch), elegir rider entre los **libres** del mismo pool con score (distancia / carga / anti-starvation).
3. Opcional: una sola llamada VRP por batch en lugar de N rutas sueltas.

La web pasaría a **consultar estado** (pedidos asignados, mapa) y, si se conserva, un botón manual sería solo **“forzar re-intento”** llamando a un endpoint admin.

### 6.6 Realtime / Supabase

Cuando `TASK.md` migre eventos a Supabase Realtime, el **disparador sigue siendo el backend** al persistir; los clientes solo reflejan el resultado. No reemplazar escrituras ni mover la decisión de asignación al frontend.

---

## 7. Dónde implementarlo (recomendación)

Alineado a reglas globales de `TASK.md` (**no mover lógica crítica solo al frontend**):

| Fase | Ubicación sugerida |
|------|---------------------|
| Corto plazo (prototipo) | Servicio en backend `PoolAutoAssignmentService` (o `PlanningPrefetchService`) invocado desde listeners post-commit + scheduler |
| Producción | Capa de dominio junto a `OrderService` / `PoolService`; credenciales del route planner solo en servidor |

La UI puede **mostrar** el estado y un **“reintentar asignación”** opcional; el ranking, límites de batch y llamadas al planner deben vivir en servidor.

---

## 8. Parámetros de configuración sugeridos

| Parámetro | Ejemplo | Efecto |
|-----------|---------|--------|
| `PLANNER_BATCH_MAX` | 25 | Tamaño máximo del subconjunto |
| `PLANNER_MAX_ROUTING_CALLS` | 200 | Techo de llamadas routing por corrida |
| `WEIGHT_WAIT`, `WEIGHT_PROX`, … | tunables | Balance SLA vs eficiencia |
| `STARVATION_MINUTES` | 45 | Umbral donde dispara boost fuerte |
| `FAIRNESS_RESERVED_SLOTS` | 5 | Slots para top-edad |
| `POOL_STRICT` | true | Excluye pedidos fuera de pool riders activos |
| `AUTO_ASSIGN_ENABLED` | true/false | Kill switch por entorno |
| `AUTO_ASSIGN_DEBOUNCE_MS` | 2000 | Anti-thrash por pool tras ráfaga de eventos |
| `MAX_ACTIVE_ORDERS_PER_RIDER` | 1 o N | Define “libre” vs en carga |

---

## 9. Métricas y pruebas

- **Distribución de espera** (p50/p95) por pedido antes de asignación.
- **Tasa de exclusión**: % pedidos que pasaron \(T\) minutos sin entrar a ningún batch (debe tender a 0).
- **Costo routing**: llamadas API / segundo y por corrida.
- **Tests unitarios**: datasets sintéticos con 1 pedido viejo lejano + muchos nuevos cercanos → el viejo debe entrar bajo política declarada.

---

## 10. Fuera de alcance (por ahora)

- Solver VRP completo en backend (se asume iteración futura).
- Predicción ML de tiempos; puede reemplazar \(f_{\text{prox}}\) más adelante.
- Re-optimización online cada movimiento del rider (requiere debounce y estado incremental).

---

## 11. Próximos pasos acordados en revisión

1. Fijar definición exacta de “route planner” objetivo (solo Geoapify secuencial vs VRP).
2. Confirmar campos disponibles en `Order` (coords, `estimatedReadyTime`, pool).
3. Elegir política anti-starvation inicial (**cuota por edad + λ de envejecimiento** suele ser suficiente).
4. Implementar **`PoolAutoAssignmentService`** (o nombre acordado): listeners tras crear pedido / rider disponible / entrega + scheduler de respaldo.
5. Deprecar o reducir la auto-asignación en `web/app/page.tsx` a un endpoint admin opcional; el flujo operativo standard sale del backend.

---

*Última actualización: incluye asignación automática backend por pool y disparadores por evento.*
