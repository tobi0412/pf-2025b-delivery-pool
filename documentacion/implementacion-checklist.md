# Checklist de implementación vs documentación

Estado del código frente a cada `.md` en `documentacion/` (revisión **mayo 2026**).

**Leyenda:** ✅ implementado y alineado · 🟡 parcial o desalineado con el doc · ❌ no implementado · — no aplica (índice / solo diseño)

---

## Resumen por archivo

| Documento | Estado global | % aprox. |
|-----------|---------------|----------|
| [guide.md](./guide.md) | — | Índice |
| [pool-operativa.md](./pool-operativa.md) | 🟡 | ~45 % |
| [optimizador.md](./optimizador.md) | 🟡 | ~70 % |
| [turnos-planificacion.md](./turnos-planificacion.md) | ❌ | ~5 % |
| [honorario.md](./honorario.md) | ❌ | ~15 % |
| [dinero-liquidacion.md](./dinero-liquidacion.md) | 🟡 | ~40 % |
| [excepciones-pedido.md](./excepciones-pedido.md) | ❌ | 0 % |
| [geocoding.md](./geocoding.md) | 🟡 | ~50 % |
| [pedidos-y-ventanas.md](./pedidos-y-ventanas.md) | 🟡 | ~55 % |
| [auth-roles.md](./auth-roles.md) | 🟡 | ~55 % |
| [gobierno-pool.md](./gobierno-pool.md) | 🟡 | ~50 % |
| [realtime.md](./realtime.md) | 🟡 | ~40 % |
| [notificaciones.md](./notificaciones.md) | ❌ | 0 % |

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
| Comercio **no** asigna manual | ❌ | `POST /api/orders/{id}/assign/{riderId}` sigue habilitado para comercio (`OrderService.assertBusinessCanAssign`) |
| Rider puede **ver** `PENDING` | ✅ | Mobile lista pendientes |
| Rider **no** toma pedidos (pool) | 🟡 | UI “Aceptar” + `asignarRepartidor`; con JWT el rider recibe 404 en assign — legacy roto/activo según auth |
| Sin rechazo discrecional | 🟡 | `HomeScreen` rechazo solo UI; sin API reject |
| Reassign automático N4–N6 | ❌ | No hay job ni `POST .../reassign` |
| Filtro booking + slot | ❌ | Solo `available` + `active` en `findAvailableActiveByPoolId` |

---

## [optimizador.md](./optimizador.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| Pre-filtrado / batch / anti-starvation | ✅ | `PlanningBatchRanker`, límites en `PlanningProperties` |
| Auto-assign por pool | ✅ | `PoolAutoAssignmentService` + tests integración |
| Refill conservador §6.8 | ✅ | `RefillGateEvaluator`, `PlanningProposalPostProcessor`, props `ASSIGN_INSERT_*`, `REFILL_*` |
| Optimizers (FIFO, greedy, Geoapify) | ✅ | `planning/*` |
| Debounce + lock por pool | ✅ | `PoolAssignmentDebouncer`, `PoolAssignmentLock` |
| Métricas por corrida | ✅ | `PlanningMetricsService`, `PlanningRunStats` |
| Geocode en planning si falta coords | ✅ | `PlanningCoordinatesHydrationService` |
| Filtro por turno/booking | ❌ | Ver `turnos-planificacion.md` |
| ETA vs fin de slot | ❌ | No implementado |
| UI admin “forzar reintento” | ❌ | Opcional en doc |
| Observabilidad expuesta en web | ❌ | Solo logs servidor |

---

## [turnos-planificacion.md](./turnos-planificacion.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| `PoolShiftSlot` | ❌ | Sin entidad |
| `RiderShiftBooking` | ❌ | Sin entidad |
| Grilla al join-pool | ❌ | Join solo comercio (`/api/businesses/me/join-pool`) |
| `POOL_ENFORCE_SHIFT_ON_ASSIGN` | ❌ | No en properties |
| Check-in / check-out | ❌ | |
| Cancelación con antelación | ❌ | |
| APIs `shift-slots` / `shift-bookings` | ❌ | |

---

## [honorario.md](./honorario.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| Documento de diseño | ✅ | |
| $/h × horas de slot | ❌ | Sin `HonorarioService` ni `motorcycle_hourly_rate` en `Pool` |
| Reparto α igual + dinámico por \(n_b\) | ❌ | |
| Slots / cupos | ❌ | |
| Penalizaciones `RiderHonorarioAdjustment` | ❌ | |
| Términos al join | ❌ | |
| API `/honorarios`, preview, costos-comercio | ❌ | |
| Snapshot al `close` | ❌ | `close` solo cambia status |
| `cash_settlement_blocked` en assign | ✅ | `OrderService.assignRider` |
| Blocked también bloquea pago horas | ❌ | No hay cálculo de horas |
| Compensación descuenta honorario neto | ❌ | |
| Sin fee plataforma | ✅ | N/A en código (correcto) |
| Misma tarifa todos los vehículos | ❌ | Sin tarifa horaria en modelo |

---

## [dinero-liquidacion.md](./dinero-liquidacion.md)

| Ítem | Estado | Notas |
|------|--------|--------|
| `Liquidation` CRUD + períodos | ✅ | `LiquidationService`, controller |
| Summary efectivo (cobrado/rendido) | ✅ | `LiquidationSummaryDTO` |
| `close` sin cálculo honorario | 🟡 | Solo `CLOSED` + timestamp |
| `PaymentService` CASH_COLLECTED / SETTLED | ✅ | |
| `CASH_ADJUSTMENT` / compensación honorario | 🟡 | Tipo existe; sin enlace a honorario |
| Liquidación = vista honorario + efectivo | ❌ | Falta UI y cálculo honorario |
| Período semanal explícito | 🟡 | Entidad permite rangos; sin regla fija en código |
| Blocked bloquea assign + horas | 🟡 | Solo assign hoy |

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

## Prioridad sugerida (cerrar gaps)

1. **Turnos** (`PoolShiftSlot`, bookings) + filtro en planning  
2. **Pool operativa:** deshabilitar assign manual comercio; alinear mobile  
3. **Honorarios** + `close` con snapshot  
4. **Incidencias** + reassign  
5. **Geocode en create order**  
6. **Notificaciones** push  
7. **Deprecar STOMP** en mobile  

---

*Generado para cruzar diseño (`documentacion/`) con el repo. Actualizar tras cada entrega.*
