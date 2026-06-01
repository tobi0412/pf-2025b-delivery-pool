# Resumen de implementación — Specs 001–019

Documento breve para el equipo. Detalle por spec en [`001-*.md`](./001-pool-operativa-asignacion-automatica.md) … [`019-*.md`](./019-mobile-offline-sync.md). Estado actualizado: **mayo 2026**.

Alcance vs informe PDF: [`documentacion/informe-alcance.md`](../documentacion/informe-alcance.md).

## Verificación (mayo 2026)

| Check | Resultado |
|-------|-----------|
| `cd api && mvn test` | ✅ 118+ tests |
| `cd web && npm run build` | ✅ OK |
| `cd mobile && npm install && npx tsc --noEmit` | ✅ OK |

---

## Qué hay en cada spec

### Operativa del pool (001–004)

| # | En una línea |
|---|--------------|
| **001** | Auto-assign en pools; comercio no asigna manual; mobile/web sin “Aceptar”. |
| **002** | Grilla de turnos (`PoolShiftSlot`): CRUD en API + admin web. |
| **003** | Reservas de turno, join de rider con invitación, “Mis turnos” en mobile. |
| **004** | Check-in/out de turno, no-show automático, solo riders en turno con check-in reciben pedidos. |

### Pedidos y planning (005–007, 013)

| # | En una línea |
|---|--------------|
| **005** | Geocode al crear pedido; si falla → `geocode_failed` y queda fuera del planning hasta retry. |
| **006** | Incidencias del rider → pedido cancelado sin penalización; mobile + listado admin web. |
| **007** | Pedidos `ASSIGNED` estancados vuelven a `PENDING` (job + reassign manual admin). |
| **013** | Planning rechaza assign si ETA pasa fin de slot o el pedido aún no está “listo en local”. |

### Honorarios y liquidación (008–012)

| # | En una línea |
|---|--------------|
| **008** | Tarifa $/h y α (reparto igual/dinámico) configurables por pool. |
| **009** | `HonorarioService`: preview por período (horas × tarifa, reparto por comercio). |
| **010** | Al cerrar liquidación se persiste snapshot inmutable + costos por comercio. |
| **011** | UI web: crear liquidación, preview, cerrar, ver costos (admin y comercio). |
| **012** | Penalizaciones/bonos (`RiderHonorarioAdjustment`) integrados en neto del rider. |

### Cierre informe (017)

| # | En una línea |
|---|--------------|
| **017** | Transferencia como registro; CBU admin/riders; liquidación auto semanal; baja miembros web; tests T-B6/T-B20/T-B48 y REQ 7.1. |

### Gobierno, realtime y notificaciones (014–016)

| # | En una línea |
|---|--------------|
| **014** | Términos versionados al join; eventos de cumplimiento (no-show, late cancel, etc.). |
| **015** | Mobile usa Supabase Realtime (lectura); STOMP eliminado. |
| **016** | Push Expo al assign/recordatorio turno; registro de token en login mobile. |

### Mobile y offline (019)

| # | En una línea |
|---|--------------|
| **019** | Cola offline: IN_TRAVEL / DELIVERED / incidencias encoladas; flush y reconciliación al reconectar. |

---

## Flujos clave (E2E mental)

1. **Rider en pool:** invitación → aceptar términos → reservar turnos → check-in → recibir pedido (auto-assign).
2. **Comercio:** crear pedido (geocode) → pedido entra al pool → liquidación semanal con preview y cierre.
3. **Excepciones:** incidencia cancela sin penalizar; pedido abandonado se reasigna; no-show marca turno y puede generar ajuste.

---

## Dónde mirar en el código

| Área | Ubicación |
|------|-----------|
| API turnos / check-in | `ShiftReservationService`, `ShiftNoShowScheduler`, `ShiftAutoCheckoutScheduler` |
| Auto-assign | `PoolAutoAssignmentService`, `RiderAssignmentEligibilityService` |
| Honorarios | `HonorarioService`, `LiquidationService.close` |
| Mobile rider | `PedidosScreen`, `MisTurnosScreen`, `JoinPoolScreen`, `supabase-realtime.service.ts` |
| Offline mobile (019) | `mobile/src/offline/*` (al implementar), [`mobile-offline-sync.md`](../documentacion/mobile-offline-sync.md) |
| Web admin pool | `web/app/pools/page.tsx`, `PoolLiquidationsSection`, `PoolPayoutSection`, `PoolIncidentsSection` |
| Liquidación auto | `LiquidationPeriodScheduler` |

---

## Config relevante (`.env` / properties)

- El filtro de turno + check-in para assign es obligatorio.
- `GEOAPIFY` / `app.geoapify.api-key` — geocode al crear pedido.
- Supabase URL/anon key — auth + realtime en web/mobile.
- Expo push — token en rider vía `PATCH /api/riders/me/push-token`.

---

## Notas para reviewers

- Los specs se implementaron **en orden 004→016** sobre la base ya existente (001–003).
- Un commit/PR por spec es lo ideal (`feat(spec-NNN): …`).
- Checklist detallado: [`checklist.md`](./checklist.md).
