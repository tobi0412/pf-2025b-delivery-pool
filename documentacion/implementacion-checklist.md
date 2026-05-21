# Checklist de implementación vs documentación

Estado del código frente a cada `.md` en `documentacion/` (revisión **mayo 2026**).

**Alcance vs informe PDF:** ver [`informe-alcance.md`](./informe-alcance.md).  
**Specs:** [`specs/checklist.md`](../specs/checklist.md) (001–017).

**Leyenda:** ✅ implementado y alineado · 🟡 parcial o desalineado con el doc · ❌ no implementado · — no aplica (índice / solo diseño)

---

## Resumen por archivo

| Documento | Estado global | % aprox. |
|-----------|---------------|----------|
| [guide.md](./guide.md) | — | Índice |
| [pool-operativa.md](./pool-operativa.md) | ✅ | ~95 % (spec 001, 007) |
| [optimizador.md](./optimizador.md) | 🟡 | ~85 % |
| [turnos-planificacion.md](./turnos-planificacion.md) | ✅ | ~90 % (specs 002–004) |
| [honorario.md](./honorario.md) | ✅ | ~85 % (specs 008–012, 017) |
| [dinero-liquidacion.md](./dinero-liquidacion.md) | ✅ | ~85 % (010, 017) |
| [excepciones-pedido.md](./excepciones-pedido.md) | ✅ | ~80 % (spec 006) |
| [geocoding.md](./geocoding.md) | ✅ | ~90 % (spec 005) |
| [pedidos-y-ventanas.md](./pedidos-y-ventanas.md) | 🟡 | ~70 % (sin estado `READY` dedicado) |
| [auth-roles.md](./auth-roles.md) | 🟡 | ~60 % |
| [gobierno-pool.md](./gobierno-pool.md) | ✅ | ~85 % (baja miembros web, CBU) |
| [realtime.md](./realtime.md) | 🟡 | ~70 % (Supabase web/mobile) |
| [notificaciones.md](./notificaciones.md) | ✅ | ~75 % (spec 016) |

---

## [guide.md](./guide.md)

| Ítem | Estado |
|------|--------|
| Índice y decisiones resumidas | — |
| Tabla “relación con código” | 🟡 actualizar desde este checklist |

---

## [pool-operativa.md](./pool-operativa.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| Asignación automática en backend | ✅ | `PoolAutoAssignmentService`, eventos, debounce, scheduler |
| Sin botón “Asignar pedidos” en web | ✅ | No encontrado en `web/` |
| Comercio **no** asigna manual | ✅ | `ConflictException` 409 si pool + auto-assign (`OrderService.assertManualAssignPermitted`) |
| Rider puede **ver** `PENDING` | ✅ | Mobile lista pendientes + banner pool |
| Rider **no** toma pedidos (pool) | ✅ | 409 en API; sin botón Aceptar si `pool_id` |
| Sin rechazo discrecional | ✅ | Sin Rechazar/Aceptar en `HomeScreen` si pool |
| Reassign automático N4–N6 | ✅ | `OrderReassignService`, job stale assigned |
| Filtro booking + slot | ✅ | `RiderAssignmentEligibilityService`, spec 004 |

---

## [optimizador.md](./optimizador.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| Pre-filtrado / batch / anti-starvation | ✅ | `PlanningBatchRanker`, límites en `PlanningProperties` |
| Prefetch burst (colas largas) | ✅ | `PoolAutoAssignmentService.resolveReadyFetchLimit`, `PLANNER_PREFETCH_BURST_MAX` |
| Auto-assign por pool | ✅ | `PoolAutoAssignmentService` + tests integración |
| Refill conservador §6.8 | ✅ | `RefillGateEvaluator` (+ `ASSIGN_INSERT_MAX_EXTRA_SECONDS`), `PlanningProposalPostProcessor` |
| Greedy: costo pickup+entrega | ✅ | `PlanningAssignmentCost` |
| Greedy: simulación posición/plan en batch | ✅ | `LocalBatchMatchingOptimizer` |
| SLA / `estimatedReadyTime` en ranker | ✅ | `WEIGHT_SLA`, `PlanningBatchRanker` |
| Emparejamiento min-cost (húngaro) | ✅ | `BatchMinCostMatcher`, `PlanningReducedCostMatrix` |
| Refill confirmación routing (Geoapify) | ✅ | `RefillGateEvaluator` + `REFILL_ROUTING_CONFIRM_RATIO` |
| Geoapify validación estricta | ✅ | `GeoapifyStrictProposalValidator` |
| Optimizers (FIFO, greedy, Geoapify) | ✅ | `planning/*` |
| Debounce + lock por pool | ✅ | `PoolAssignmentDebouncer`, `PoolAssignmentLock` |
| Métricas por corrida | ✅ | `PlanningMetricsService`, `PlanningRunStats` |
| Geocode en planning si falta coords | ✅ | `PlanningCoordinatesHydrationService` |
| Filtro por turno/booking | ✅ | `RiderAssignmentEligibilityService` + `slotEndAt` en planning |
| ETA vs fin de slot | ✅ | `RefillGateEvaluator` `shift_end_exceeded` |
| UI admin “forzar reintento” | ✅ | `POST /pools/{id}/planning/run` (ADMIN) |
| Algoritmo documentado §12 | ✅ | `optimizador.md` |
| Observabilidad API última corrida | ✅ | `GET /pools/{id}/planning/metrics`, `PlanningRunReport` |
| Prefetch inteligente | ✅ | `PlanningPrefetchSelector` |
| Pre-filtro efectivo/geocerca en matriz | ✅ | `PlanningPairEligibilityChecker` |
| Clustering geográfico en batch | ✅ | `PlanningGeoClusterer` |
| Geoapify batch acotado prod | ✅ | `PLANNER_BATCH_MAX_GEOAPIFY` |
| Colapso mismo comercio | ✅ | `SAME_BUSINESS_DISCOUNT_METERS` |
| IN_TRAVEL en refill | ✅ | `in_travel_pickup_invalid` |
| Velocidad nominal por franja | ✅ | `PlanningNominalSpeed` |
| Refill pickup+delivery en Δ | ✅ | `RefillGateEvaluator` polilínea extendida |
| Matriz haversine + routing dudoso | ✅ | `PlanningReducedCostMatrix` |

---

## [turnos-planificacion.md](./turnos-planificacion.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| `PoolShiftSlot` | ✅ | Spec 002 |
| `RiderShiftBooking` | ✅ | Spec 003 |
| Grilla al join-pool rider | ✅ | `RiderJoinPoolIntegrationTest` |
| `POOL_ENFORCE_SHIFT_ON_ASSIGN` | ✅ | Properties + spec 004 |
| Check-in / check-out | ✅ | API + mobile Mis turnos |
| Cancelación con antelación | ✅ | Reglas en booking service |
| APIs `shift-slots` / `shift-bookings` | ✅ | |

---

## [honorario.md](./honorario.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| Documento de diseño | ✅ | |
| $/h × horas de slot (H1) | ✅ | `HonorarioService`, `pool.hourly_rate` |
| Reparto α igual + dinámico por \(n_b\) | ✅ | Ajuste redondeo B20 |
| Slots / cupos | ✅ | Spec 002–003 |
| Penalizaciones `RiderHonorarioAdjustment` | ✅ | Spec 012 |
| Términos al join | ✅ | Spec 014 |
| API preview, costos-comercio | ✅ | Specs 009–011 |
| Snapshot al `close` | ✅ | `LiquidationService.close` |
| `cash_settlement_blocked` en assign | ✅ | `OrderService.assignRider` |
| Compensación descuenta honorario neto | ✅ | `HonorarioServiceIntegrationTest` |
| CBU pagos fuera del sistema | ✅ | Spec 017, `informe-alcance.md` |
| Sin fee plataforma | ✅ | N/A en código (correcto) |

---

## [dinero-liquidacion.md](./dinero-liquidacion.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| `Liquidation` CRUD + períodos | ✅ | `LiquidationService`, controller |
| Summary efectivo (cobrado/rendido) | ✅ | `LiquidationSummaryDTO` |
| `close` con snapshot honorario | ✅ | Spec 010 |
| `PaymentService` CASH / TRANSFER registro | ✅ | Spec 017 |
| Liquidación = vista honorario + efectivo | ✅ | Web spec 011 |
| Período semanal automático | ✅ | `LiquidationPeriodScheduler` |
| Blocked bloquea assign | ✅ | Tests payment |

---

## [excepciones-pedido.md](./excepciones-pedido.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| Entidad / API `OrderIncident` | ❌ | |
| Cancel por incidencia sin penalizar | ❌ | Rider no puede `CANCELLED` directo |
| Reassign tras incidencia | ❌ | |
| Catálogo de códigos | ❌ | |

---

## [geocoding.md](./geocoding.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| `GeoapifyGeocodeService` | ✅ | |
| Persistir coords en **crear pedido** automático | ❌ | Geocode en planning (`PlanningCoordinatesHydrationService`) y pool admin |
| `PersistGeocodedCoordsDTO` (cliente envía coords) | ✅ | `OrderController`, `BusinessController` |
| No asignar sin coords | 🟡 | Depende de filtros en planning; no validación dura única en doc |
| Flag `geocode_failed` | ❌ | |

---

## [pedidos-y-ventanas.md](./pedidos-y-ventanas.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| Campo `estimated_ready_time` | ✅ | En `Order` + DTO |
| Uso en planner (time windows) | ✅ | `GeoapifyRoutePlannerClient` |
| `ASSIGN_REQUIRE_READY_WINDOW` | 🟡 | Prop existe, default **false** |
| Sin SLA penalización agresiva | ✅ | No hay `SLA_DELIVERY_LATE` automático |
| Refill complejo (no MAX_ACTIVE=1) | ✅ | Default `MAX_ACTIVE_ORDERS_PER_RIDER=2` + gates |

---

## [auth-roles.md](./auth-roles.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| JWT Supabase en API | ✅ | `SecurityConfig` + `AppJwtAuthenticationConverter` |
| Roles `ROLE_BUSINESS`, `ROLE_RIDER`, `ROLE_ADMIN` | ✅ | Metadata JWT |
| Admin pool ≈ `canManagePoolMembership` | 🟡 | `PoolAuthorization`; no rol dedicado `POOL_ADMIN` |
| Sin admin global producto | 🟡 | Existe `ROLE_ADMIN` técnico |
| Join comercio por invitación | ✅ | `join-pool`, `pool_invitations` |
| Join **rider** por invitación | ❌ | Solo comercio en web; riders sin join-pool |
| Mobile onboarding sin hardcode | 🟡 | `linkAccountByEmail`; pendiente flujo definitivo |
| Web Supabase login/register | ✅ | |

---

## [gobierno-pool.md](./gobierno-pool.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| Crear invitaciones | ✅ | `POST /api/pools/{id}/invitations` |
| Un admin por pool (negocio) | ✅ | `admin_business_id`, validación en `joinPool` |
| Alta comercio vía invitación | ✅ | |
| Expulsión moto / baja | 🟡 | `active` en rider; sin flujo documentado completo |
| Editar `hourly_rate`, α | ❌ | Campos no en `Pool` |
| Cerrar liquidación | ✅ | `close` (sin honorarios) |
| Pool de un comercio | ✅ | Soportado por modelo |

---

## [realtime.md](./realtime.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| Web: Supabase Realtime `orders` + `riders` | ✅ | `use-delivery-realtime.ts` |
| Escritura solo API | ✅ | |
| STOMP deprecado | 🟡 | Web migrado; **mobile** sigue con `@stomp/stompjs` |
| Tablas `shift_bookings`, `liquidations` | ❌ | No publicadas (no existen shifts) |
| `order_incidents` | ❌ | |

---

## [notificaciones.md](./notificaciones.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| Push Expo | ❌ | |
| Email transaccional | 🟡 | Supabase auth email; sin emails operativos |
| Aviso asignación / check-in / no-show | ❌ | |

---

## Prioridad sugerida (pendientes menores)

1. Estado `READY` explícito vs `estimated_ready_time` (alineación informe REQ 3).  
2. Test dedicado “sin rider disponible” (REQ 3.3).  
3. Export PDF/CSV historial liquidación (REQ 7.3 opcional).  
4. Deprecar restos STOMP si quedan referencias legacy.  

---

*Generado para cruzar diseño (`documentacion/`) con el repo. Ver también [`informe-alcance.md`](./informe-alcance.md).*
