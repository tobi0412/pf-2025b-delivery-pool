# Pantalla Métricas del pool — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantalla `/metricas` con **dos vistas por rol**: comercio (operación, costo, efectivo, resumen del servicio) y admin del pool (tabs Operación | Capacidad | Socios | Dinero | Gobierno). Carga progresiva por `part` en endpoints dedicados.

**Architecture (2026-06):** Endpoints separados `GET .../metrics/business` y `GET .../metrics/admin`. Comercio ya no ve “Salud del pool”. Admin elige pool (persistido en `metricas-preferences`). Legacy `GET .../metrics` se mantiene temporalmente.

**Tech Stack:** Spring Boot (API), JPQL/native queries, JUnit integration tests, Next.js App Router, Tailwind, shadcn/ui, recharts (`web/components/ui/chart.tsx`).

**Alcance dual-role:**

| Rol | UI | API |
|-----|-----|-----|
| Comercio | Scroll + secciones (costo/efectivo colapsables en mobile) | `part=summary\|charts\|financial\|cash\|trust` |
| Admin | Tabs + selector pool | `part=operations\|capacity\|quality\|equity\|financial\|governance` |

Ver `specs/025-metricas-pool-pantalla.md` para contratos completos.

**Alcance original (comercio):**

| Incluye | Excluye (ya existe) |
|---------|---------------------|
| Bloque 2: rendimiento operativo (tendencias) | Mapa, pedidos activos → `/` |
| Bloque 5: salud del pool | Costos, honorarios → `/liquidaciones` semanal |
| Selector 7d / 30d / liquidación actual | Efectivo, compensación → `/liquidaciones` diaria |
| | Detalle pedido a pedido → `/orders/history` |

---

## File map

| File | Responsibility |
|------|----------------|
| `api/.../dto/PoolMetricsDTO.java` | Respuesta JSON agregada |
| `api/.../dto/PoolMetricsPeriodDTO.java` | Metadatos del rango consultado |
| `api/.../dto/BusinessOperationalMetricsDTO.java` | KPIs del comercio |
| `api/.../dto/PoolHealthMetricsDTO.java` | KPIs de salud del pool |
| `api/.../dto/DailyCountDTO.java`, `HourlyCountDTO.java` | Series para gráficos |
| `api/.../service/PoolMetricsService.java` | Orquestación + resolución de período |
| `api/.../persistence/PoolMetricsJpaDao.java` | Queries agregadas (orders, shifts, compliance) |
| `api/.../controller/PoolMetricsController.java` | REST endpoint |
| `api/.../test/.../PoolMetricsIntegrationTest.java` | Test de contrato del endpoint |
| `web/app/metricas/page.tsx` | Página principal |
| `web/components/metrics/PoolMetricsDashboard.tsx` | Layout KPIs + gráficos |
| `web/components/metrics/MetricsPeriodSelector.tsx` | Tabs 7d / 30d / liquidación |
| `web/lib/metrics-api.ts` | Tipos TS + fetch helper |
| `web/lib/metricas-preferences.ts` | Persistir período en localStorage |
| `web/components/CommerceAppNav.tsx` | Ítem "Métricas" |
| `specs/025-metricas-pool-pantalla.md` | Spec breve (opcional, 1 página) |

---

## API contract

### Request

```
GET /api/pools/{poolId}/metrics?business_id={businessId}&period=7d|30d|liquidation&liquidation_id={optional}
```

| Param | Required | Notes |
|-------|----------|-------|
| `business_id` | sí | Comercio seleccionado en el shell |
| `period` | no (default `7d`) | `7d`, `30d`, `liquidation` |
| `liquidation_id` | solo si `period=liquidation` | Si omitido → liquidación OPEN más reciente del pool |

### Response (shape)

```json
{
  "period": {
    "type": "7d",
    "start": "2026-05-24T00:00:00",
    "end": "2026-05-31T23:59:59",
    "liquidation_id": null
  },
  "business": {
    "business_id": 1,
    "delivered_count": 42,
    "cancelled_count": 3,
    "success_rate": 0.933,
    "assigned_within_threshold_pct": 0.85,
    "assignment_threshold_minutes": 10,
    "avg_assignment_minutes": 5.2,
    "median_assignment_minutes": 4.0,
    "avg_pickup_minutes": 8.1,
    "median_pickup_minutes": 7.0,
    "avg_total_delivery_minutes": 25.3,
    "median_total_delivery_minutes": 22.0,
    "pool_delivered_count": 180,
    "pool_share_pct": 0.233,
    "geocode_failed_count": 2,
    "orders_by_day": [{ "date": "2026-05-25", "count": 6 }],
    "orders_by_hour": [{ "hour": 12, "count": 15 }]
  },
  "pool": {
    "delivered_count": 180,
    "cancelled_count": 12,
    "shift_reserved_count": 45,
    "shift_completed_count": 41,
    "shift_completion_rate": 0.911,
    "riders_cash_blocked_count": 1,
    "orders_abandoned_count": 2,
    "orders_reassigned_count": 0,
    "penalties_total": 15000.0,
    "planning_wait_p50_minutes": 3.2,
    "planning_wait_p95_minutes": 12.5,
    "planning_snapshot_at": "2026-05-31T18:42:00"
  }
}
```

### Reglas de cálculo

| Métrica | Fuente | Ventana |
|---------|--------|---------|
| Entregados / cancelados | `orders.status`, filtro por `delivered_date` / `cancelled_date` | Período |
| Tasa de éxito | `delivered / (delivered + cancelled)` | Período |
| Tiempo asignación | `assigned_date - creation_date` (solo pedidos con ambos) | Período, entregados |
| Tiempo retiro | `picked_up_date - assigned_date` | Período, entregados con pickup |
| Tiempo total entrega | `delivered_date - creation_date` | Período, entregados |
| % asignados \< 10 min | count(`assigned_date - creation_date <= 10`) / count(asignados) | Período |
| Pedidos/día | `GROUP BY DATE(delivered_date)` | Período, comercio |
| Pedidos/hora | `GROUP BY EXTRACT(HOUR FROM delivered_date)` | Período, comercio |
| % uso pool | `business_delivered / pool_delivered` | Período |
| Geocode fallido | count orders con `geocode_failed = true` creados en período | Período |
| Turnos cumplidos | eventos `COMPLETED` vs reservas en `shift-history` | Período |
| Riders bloqueados | `riders.cash_settlement_blocked = true` en pool | Snapshot actual |
| Abandonados | `RiderComplianceEvent` code `ORDER_ABANDONED` | Período |
| Reasignados | `HonorarioAdjustment` code `ORDER_ABANDONED` con `order_id` distinto duplicado **o** contar compliance `ORDER_ABANDONED` (usar compliance como fuente única en MVP) | Período |
| Penalizaciones | `SUM(amount)` adjustments negativos del pool en período | Período |
| READY p50/p95 | `PlanningMetricsService.getLastRun(poolId)` | **Snapshot** (última corrida, no histórico) |

**Nota producto:** `planning_wait_*` se muestra con hint "Última corrida del optimizador" porque no hay histórico persistido por día.

---

## Phase 1 — Backend agregador (MVP)

### Task 1: DTOs

**Files:**
- Create: `api/src/main/java/ar/edu/itba/backend/dto/DailyCountDTO.java`
- Create: `api/src/main/java/ar/edu/itba/backend/dto/HourlyCountDTO.java`
- Create: `api/src/main/java/ar/edu/itba/backend/dto/PoolMetricsPeriodDTO.java`
- Create: `api/src/main/java/ar/edu/itba/backend/dto/BusinessOperationalMetricsDTO.java`
- Create: `api/src/main/java/ar/edu/itba/backend/dto/PoolHealthMetricsDTO.java`
- Create: `api/src/main/java/ar/edu/itba/backend/dto/PoolMetricsDTO.java`

- [ ] **Step 1:** Crear records con `@JsonProperty` snake_case (seguir `PlanningRunReportDTO`).
- [ ] **Step 2:** Compilar: `cd api && mvn -q -DskipTests compile`

### Task 2: PoolMetricsJpaDao — conteos y tiempos

**Files:**
- Create: `api/src/main/java/ar/edu/itba/backend/persistence/PoolMetricsJpaDao.java`
- Test: `api/src/test/java/ar/edu/itba/backend/persistence/PoolMetricsJpaDaoTest.java` (opcional unit con `@DataJpaTest`; preferir integration en Task 4)

Queries mínimas a implementar:

```java
public long countByBusinessAndStatusBetween(
    long businessId, OrderStatus status, LocalDateTime start, LocalDateTime end, String dateField);

public List<Object[]> avgAndMedianMinutes(
    long businessId, LocalDateTime start, LocalDateTime end, String expression);

public double assignedWithinThresholdPct(
    long businessId, LocalDateTime start, LocalDateTime end, int thresholdMinutes);

public List<DailyCountDTO> ordersByDay(long businessId, LocalDateTime start, LocalDateTime end);

public List<HourlyCountDTO> ordersByHour(long businessId, LocalDateTime start, LocalDateTime end);

public long countGeocodeFailedCreatedBetween(long businessId, LocalDateTime start, LocalDateTime end);

public long countRidersCashBlockedInPool(long poolId);

public long countComplianceEvents(long poolId, ComplianceEventCode code, LocalDateTime start, LocalDateTime end);

public BigDecimal sumPenaltiesInPoolBetween(long poolId, LocalDateTime start, LocalDateTime end);
```

- [ ] **Step 1:** Implementar `countByBusinessAndStatusBetween` usando `delivered_date` / `cancelled_date`.
- [ ] **Step 2:** Implementar promedios con JPQL `AVG` y mediana vía query nativa PostgreSQL `PERCENTILE_CONT(0.5)` (3 expresiones: assignment, pickup, total).
- [ ] **Step 3:** Implementar `ordersByDay` y `ordersByHour`.
- [ ] **Step 4:** Reutilizar `OrderJpaDao.countDeliveredInPoolBetween` y `countDeliveredByBusinessInPoolBetween` ya existentes para totales pool/comercio.

### Task 3: PoolMetricsService + Controller

**Files:**
- Create: `api/src/main/java/ar/edu/itba/backend/service/PoolMetricsService.java`
- Create: `api/src/main/java/ar/edu/itba/backend/controller/PoolMetricsController.java`
- Modify: inject deps (`PoolMetricsJpaDao`, `OrderJpaDao`, `LiquidationJpaDao`, `ShiftReservationService`, `PlanningMetricsService`, `BusinessJpaDao`)

**Service — resolución de período:**

```java
public PoolMetricsDTO buildMetrics(
    long poolId,
    long businessId,
    String period,
    Long liquidationId,
    Authentication auth
) {
    Business business = businessService.getByIdForAuthUser(businessId, AuthUserIds.jwtSubject(auth));
    if (business.getPool() == null || !business.getPool().getId().equals(poolId)) {
        throw new IllegalArgumentException("El comercio no pertenece al pool");
    }
    MetricsWindow window = resolveWindow(poolId, period, liquidationId);
    // ... aggregate business + pool blocks
}
```

**Controller:**

```java
@GetMapping("/api/pools/{poolId}/metrics")
@PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #poolId)")
public ResponseEntity<PoolMetricsDTO> metrics(
    @PathVariable long poolId,
    @RequestParam(name = "business_id") long businessId,
    @RequestParam(defaultValue = "7d") String period,
    @RequestParam(name = "liquidation_id", required = false) Long liquidationId,
    Authentication authentication
) {
    return ResponseEntity.ok(
        poolMetricsService.buildMetrics(poolId, businessId, period, liquidationId, authentication)
    );
}
```

**Shift completion:** reutilizar `shiftReservationService.historyForPool(poolId, from, to, null)` y contar event types `COMPLETED` vs reservas creadas (`CREATED` / bookings activas). Documentar fórmula en el service.

- [ ] **Step 1:** Implementar `resolveWindow` para `7d`, `30d`, `liquidation`.
- [ ] **Step 2:** Armar DTO completo en `buildMetrics`.
- [ ] **Step 3:** Exponer controller.
- [ ] **Step 4:** Compilar: `cd api && mvn -q -DskipTests compile`

### Task 4: Integration test

**Files:**
- Create: `api/src/test/java/ar/edu/itba/backend/integration/PoolMetricsIntegrationTest.java`

Escenario (reutilizar seed o `@Sql` como otros tests):

1. Pool 1, business 1, rider 1.
2. Crear 3 pedidos DELIVERED con timestamps conocidos + 1 CANCELLED en últimos 7 días.
3. `GET /api/pools/1/metrics?business_id=1&period=7d` autenticado como dueño del comercio.
4. Assert: `delivered_count == 3`, `cancelled_count == 1`, `success_rate == 0.75`, `orders_by_day` no vacío.

- [ ] **Step 1:** Escribir test fallando.
- [ ] **Step 2:** Run: `cd api && mvn -q test -Dtest=PoolMetricsIntegrationTest`
- [ ] **Step 3:** Ajustar queries hasta PASS.
- [ ] **Step 4:** Commit: `feat(api): add pool metrics aggregation endpoint`

---

## Phase 2 — Frontend pantalla Métricas (MVP visual)

### Task 5: Tipos y fetch

**Files:**
- Create: `web/lib/metrics-api.ts`
- Create: `web/lib/metricas-preferences.ts`

```typescript
export type MetricsPeriod = "7d" | "30d" | "liquidation"

export async function fetchPoolMetrics(
  authFetch: AuthFetch,
  poolId: number,
  businessId: number,
  period: MetricsPeriod,
  liquidationId?: number | null,
): Promise<PoolMetricsDTO> {
  const params = new URLSearchParams({
    business_id: String(businessId),
    period,
  })
  if (period === "liquidation" && liquidationId) {
    params.set("liquidation_id", String(liquidationId))
  }
  const res = await authFetch(`/api/pools/${poolId}/metrics?${params}`)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}
```

- [ ] **Step 1:** Definir tipos TS espejo del DTO Java.
- [ ] **Step 2:** Helper de fetch + preferencias localStorage (patrón `liquidaciones-preferences.ts`).

### Task 6: Componentes UI

**Files:**
- Create: `web/components/metrics/MetricsPeriodSelector.tsx`
- Create: `web/components/metrics/MetricsKpiGrid.tsx`
- Create: `web/components/metrics/OrdersByDayChart.tsx`
- Create: `web/components/metrics/DeliveryTimesSummary.tsx`
- Create: `web/components/metrics/PoolHealthSection.tsx`
- Create: `web/components/metrics/PoolMetricsDashboard.tsx`

**Layout:**

```
┌─ Hero: Métricas · subtítulo "Tu comercio en el pool" ─────────────┐
│ [7 días] [30 días] [Liquidación actual]                            │
├─ KPI row (4 cards) ────────────────────────────────────────────────┤
│ Entregados | Cancelados | Tasa éxito | % asignados <10 min         │
├─ Grid 2 cols ──────────────────────────────────────────────────────┤
│ Pedidos por día (LineChart)  | Tiempos med/median (stat list)      │
├─ Salud del pool ───────────────────────────────────────────────────┤
│ Turnos cumplidos | Bloqueados efectivo | Abandonados | READY p50/p95│
└─ Link: "Ver historial" / "Ver liquidaciones" ──────────────────────┘
```

Usar `CommerceStat` de `commerce-ui.tsx` para KPIs y `ChartContainer` de `web/components/ui/chart.tsx` + recharts para la línea.

Estados vacíos:
- Sin pool → card dashed "Unite a un pool para ver métricas" + link `/pools`
- Sin pedidos en período → KPIs en 0 + mensaje neutral

- [ ] **Step 1:** `MetricsKpiGrid` + formateo ARS/minutos (`Intl`, `formatDuration`).
- [ ] **Step 2:** `OrdersByDayChart` con recharts.
- [ ] **Step 3:** `PoolHealthSection` con badges y hint en planning snapshot.
- [ ] **Step 4:** Componer `PoolMetricsDashboard`.

### Task 7: Página y navegación

**Files:**
- Create: `web/app/metricas/page.tsx`
- Modify: `web/components/CommerceAppNav.tsx`

**Nav:** agregar entre Historial y Pools:

```typescript
import { BarChart3 } from "lucide-react"
{ href: "/metricas", label: "Métricas", icon: BarChart3 },
```

**Page:** mismo patrón que `web/app/orders/history/page.tsx`:
- `useCommerceAppShell()`
- `CommercePageFrame` con selector de comercio
- Derivar `poolId` de `businesses.find(b => b.id === selectedBusinessId)?.pool_id`
- Fetch metrics on `[selectedBusinessId, period, poolId]`

- [ ] **Step 1:** Crear `page.tsx`.
- [ ] **Step 2:** Actualizar nav.
- [ ] **Step 3:** Verificar manualmente: `cd web && npm run dev` → `/metricas`
- [ ] **Step 4:** Commit: `feat(web): add pool metrics dashboard page`

### Task 8: E2E smoke (opcional pero recomendado)

**Files:**
- Create: `web/app/e2e/metricas/page.tsx` (mock API, patrón `e2e/liquidaciones`)
- Create: `web/e2e/metricas.spec.ts`

- [ ] **Step 1:** Fixture con DTO mock.
- [ ] **Step 2:** Assert título "Métricas", KPI entregados visible, chart renderiza.
- [ ] **Step 3:** Run: `cd web && npm run test:e2e -- metricas.spec.ts`

---

## Phase 3 — Enriquecimientos (post-MVP)

Implementar solo después de que Phase 1+2 estén en main y validadas.

### Task 9: Franja horaria + histograma

- [ ] Agregar `delivery_minutes_histogram: { bucket: string, count: number }[]` al DTO (buckets: 0-15, 15-30, 30-45, 45+).
- [ ] Gráfico de barras por hora (`orders_by_hour`) en frontend.
- [ ] Histograma de tiempos de entrega.

### Task 10: Comparación semana vs semana

- [ ] Extender API con `?compare=previous` que devuelva `business_previous` con mismos campos.
- [ ] UI: flechas ↑↓ en KPIs con delta %.

### Task 11: Zona geo (si hay coordenadas)

- [ ] Backend: agrupar por celda geohash o bucket de distancia desde el comercio.
- [ ] UI: tabla top 5 zonas (sin mapa pesado).

### Task 12: Persistir histórico planning

- [ ] Tabla `planning_run_snapshots` o ampliar logs; alimentar p50/p95 por período real.
- [ ] Reemplazar hint "última corrida" por métrica histórica.

---

## Self-review (spec coverage)

| Requisito conversación | Task |
|------------------------|------|
| Entregados vs cancelados | Task 2, 6 |
| Tasa de éxito | Task 2, 6 |
| % asignados \< X min | Task 2 (threshold 10), 6 |
| Promedio/mediana tiempos | Task 2, 6 |
| Pedidos por día | Task 2, 6 |
| Pedidos por franja horaria | Task 2 (MVP incluye), Task 9 (chart) |
| Geocode fallido | Task 2, 6 |
| % turnos cumplidos | Task 3, 6 |
| Riders bloqueados efectivo | Task 2, 6 |
| Abandonados / reasignados | Task 2, 3 |
| Penalizaciones agregadas | Task 2, 6 |
| READY p50/p95 | Task 3 (snapshot), Task 12 (histórico) |
| No duplicar Operaciones/Liquidaciones | Alcance explícito |
| Nav "Métricas" | Task 7 |
| Perspectiva pool + comercio | DTO dual `business` + `pool` |

---

## Orden de implementación recomendado

1. Task 1 → 4 (backend completo + test verde)
2. Task 5 → 7 (pantalla usable end-to-end)
3. Task 8 (smoke e2e)
4. Tasks 9–12 según prioridad del equipo

**Estimación:** ~1–2 días backend, ~1 día frontend MVP, +0.5 día e2e/pulido.
