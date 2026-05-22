# Guía de documentación — DeliveryPool

Índice para navegar el diseño del producto. Los documentos viven en **`documentacion/`**; el código fuente de verdad sigue en `api/`, `web/`, `mobile/`.

**Documentos normativos del curso (raíz del repo):** `SPEC.md`, `TASK.md`, informe `Grupo04-2doCiclo (1).pdf`.

---

## Cómo leer esto

1. **Implementar en orden** → [`specs/README.md`](../specs/README.md) (specs **001–016**, un commit cada uno).
2. **Producto y reglas de negocio** → `pool-operativa.md` y `dinero-liquidacion.md`.
3. **Implementar asignación / planning** → `optimizador.md` + `turnos-planificacion.md`.
4. **Implementar honorarios / liquidación** → `honorario.md` + `dinero-liquidacion.md`.
5. **Mobile / auth / realtime / offline** → `auth-roles.md`, `realtime.md`, `notificaciones.md`, `mobile-offline-sync.md`.

---

## Mapa de documentos

| Archivo | Qué responde | Cuándo leerlo |
|---------|----------------|---------------|
| **[pool-operativa.md](./pool-operativa.md)** | ¿Quién asigna? ¿Manual? ¿PENDING visible? ¿Auto-assign? | Antes de tocar `PoolAutoAssignmentService` o UI mobile |
| **[turnos-planificacion.md](./turnos-planificacion.md)** | Slots, bookings, cupos, filtro de riders, fin de turno | Al diseñar entidades de turno + planning |
| **[optimizador.md](./optimizador.md)** | Algoritmo completo (§12), batch, greedy, refill, Geoapify | Al extender `planning/*` |
| **[honorario.md](./honorario.md)** | $/h rider, reparto α comercios, penalizaciones, casos borde | Al implementar `HonorarioService` y cierre liquidación |
| **[dinero-liquidacion.md](./dinero-liquidacion.md)** | Efectivo vs honorario, `close`, blocked, compensación | Al trabajar `LiquidationService` / pagos |
| **[excepciones-pedido.md](./excepciones-pedido.md)** | Incidencias, cancelación, reassign sin penalizar | Al agregar API de incidencias |
| **[geocoding.md](./geocoding.md)** | Dirección sin coords → geocode backend | Al crear/actualizar pedidos |
| **[pedidos-y-ventanas.md](./pedidos-y-ventanas.md)** | `estimated_ready_time`, refill complejo | Al tunear planning y formulario de pedido |
| **[auth-roles.md](./auth-roles.md)** | Admin pool, join comercio/rider, onboarding | Auth Supabase + mobile |
| **[gobierno-pool.md](./gobierno-pool.md)** | Invitaciones, expulsiones, tarifas, α | `PoolController`, admin UI |
| **[realtime.md](./realtime.md)** | Supabase sí, STOMP no; qué tablas publicar | Migración realtime |
| **[notificaciones.md](./notificaciones.md)** | Push Expo + email | Jobs de turno y asignación |
| **[arquitectura-produccion.md](./arquitectura-produccion.md)** | Prod AWS, escalado N instancias, ElastiCache | Antes de cambiar `infra/` o coordinación multi-instancia |
| **[mobile-offline-sync.md](./mobile-offline-sync.md)** | Diseño cola offline mobile (mutaciones, flush, reconciliación) | Antes de implementar soporte sin conexión en rider app |
| **[pendientes-3er-ciclo.md](./pendientes-3er-ciclo.md)** | Pendientes detallados vs informe 3er ciclo (backend/web/mobile) | Antes de la defensa o para planificar sprints finales |
| **[informe-alcance.md](./informe-alcance.md)** | REQ 1–7 cubiertos vs informe (resumen defensa) | Cruce rápido con casos de prueba §30–31 |
| **[correcciones-informe-3er-ciclo.md](./correcciones-informe-3er-ciclo.md)** | Correcciones recomendadas al informe académico (gaps, casos de prueba, arquitectura) | Antes de revisar o entregar `3er ciclo de entregables.md` |

---

## Decisiones de producto (resumen ejecutivo)

### Asignación

- **Siempre automática** por backend; comercio **no** asigna manual.
- Rider **puede ver** `PENDING` pero **no** “tomar” pedidos en pool.
- Candidato = mismo pool + **booking en slot actual** + **available** + filtros (geo, efectivo, cupo activos).

### Turnos

- Motos **reservan slots** con cupo al unirse al pool; cambios con **antelación**.
- Planificación **por pool**; si está en horario de slot trabajado → puede recibir pedidos.
- Deseable: no asignar si ETA **pasa mucho** el fin del slot (fase 2).

### Dinero

- Rider: **solo $/h** por slots cumplidos.
- Comercios: pagan `costo_total_pool` repartido **α igual + (1−α) por cantidad de pedidos** (MVP).
- **Sin fee** de plataforma.
- **Liquidación** = vista de cierre (honorario + efectivo del período).
- `cash_settlement_blocked` → **no** asignar **ni** pagar horas.
- Faltante de efectivo → **descuenta honorario neto**.

### Excepciones

- **Incidencia** libera rider **sin** penalización; cancelación por ese flujo.

### Técnico

- **STOMP deprecado** → Supabase Realtime lectura; escritura solo API.
- **Geocode** en backend si hay dirección sin coords.
- **Refill** multi-pedido **complejo** (`optimizador.md` §6.8).
- **Push** (Expo) preferido; **email** como respaldo.

---

## Checklist implementación vs diseño

Estado detallado archivo por archivo: **[implementacion-checklist.md](./implementacion-checklist.md)** (✅ / 🟡 / ❌ por ítem).

---

## Relación con el código (marzo 2026)

| Área | Implementado | Documentado en |
|------|--------------|----------------|
| Auto-assign pool | Parcial (`PoolAutoAssignmentService`) | `optimizador.md`, `pool-operativa.md` |
| Planning / Geoapify | Parcial (`planning/*`) | `optimizador.md` |
| Slots / bookings | No | `turnos-planificacion.md`, `honorario.md` §5 |
| Honorarios / reparto α | No | `honorario.md` |
| Liquidación efectivo | Parcial | `dinero-liquidacion.md` |
| Incidencias | No | `excepciones-pedido.md` |
| Geocode fallback persistido | Revisar en `OrderService` | `geocoding.md` |
| Supabase Realtime | En migración | `realtime.md` |
| Push / email | No | `notificaciones.md` |

`CONTEXTO_IA.md` en la raíz puede estar **desactualizado**; preferir esta carpeta.

---

## Orden sugerido de implementación

Ver **[`specs/README.md`](../specs/README.md)** — specs **001 a 016** (un commit funcional cada uno).

```mermaid
flowchart LR
  A[001 operativa] --> B[002-004 turnos]
  B --> C[005-007 geo incidencias]
  C --> D[008-012 honorarios]
  D --> E[013-016 polish]
```

---

## Referencias externas

- `../SPEC.md` — modelo de datos y fases  
- `../TASK.md` — plan de ejecución (actualizar paths a `documentacion/`)  
- `../Grupo04-2doCiclo (1).pdf` — REQ 5–7, honorarios cooperativos  

---

*Última actualización: reorganización en `documentacion/` + decisiones de producto del equipo.*
