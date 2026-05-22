# Discovery de pools y solicitud de ingreso

Documento de producto para **spec [024](../specs/024-discovery-y-solicitud-join-pool.md)** (implementado v1). Complementa [`gobierno-pool.md`](./gobierno-pool.md) y [`auth-roles.md`](./auth-roles.md).

---

## Decisiones cerradas (v1)

| Tema | Elección |
|------|----------|
| Join discovery | Solicitud + aprobación admin (invitación por token sigue igual) |
| Rider slots | **Después** de aprobación admin (estado `ACCEPTED` → completar ingreso) |
| UI discovery v1 | **Lista + distancia** (sin mapa) |
| Bloqueo fraude | Global (`pool_join_blocked` en rider/comercio) |
| Cooldown post-expulsión operativa | 0 días (MVP) |
| Pools llenos | Visibles en gris; auto-rechazo `AUTO_REJECTED` al solicitar |
| Expiración PENDING | 7 días (`POOL_JOIN_REQUEST_EXPIRY_DAYS`) |

## 1. Problema de negocio

Hoy el alta a un pool es **100 % por invitación**: el admin genera un token y lo comparte por WhatsApp, mail o link. Funciona para redes cerradas, pero deja fuera a:

- Comercios recién registrados en la zona que no conocen ningún pool.
- Repartidores que completaron el registro mobile pero nunca recibieron invitación.

El informe asume pools geolocalizados con radio operativo (`operation_radius_meters`, centro del pool). Esa misma geometría puede servir para **mostrar pools relevantes** sin convertir la plataforma en un directorio público abierto.

---

## 2. Principios de diseño

| Principio | Implicación |
|-----------|-------------|
| **Admin sigue siendo gatekeeper** | Discovery no es “entrar gratis”: es **pedir permiso** visible para el admin. |
| **Invitación ≠ discovery** | La invitación sigue siendo el camino rápido (join directo). Discovery es autoservicio para quien no tiene contacto previo. |
| **Misma geocerca** | Si el comercio/rider no está dentro del radio del pool, no puede solicitar (igual que en join por invitación). |
| **Fraude tiene memoria** | Expulsión por fraude bloquea reingreso por discovery (y conviene bloquear también invitaciones salvo override admin). |
| **Operativa ≠ fraude** | Baja por no-show repetido u otras faltas **no** implica bloqueo permanente de discovery (puede haber cooldown). |
| **Privacidad mínima** | El listado no expone CBU, roster completo ni datos sensibles del admin. |

---

## 3. Actores y pantallas

### 3.1 Repartidor sin pool (mobile)

**Entrada:** `PedidosScreen` cuando `pool_id == null`.

**Flujo propuesto:**

1. **Explorar pools cercanos** → lista/mapas con distancia aproximada.
2. Tocar un pool → detalle: nombre, tarifa horaria, cupos, extracto del reglamento.
3. Aceptar términos + mensaje opcional (“Trabajo zona Palermo, moto”).
4. Enviar solicitud.
5. Ver estado: *Pendiente de aprobación* / *Rechazada (sin cupo)* / *Aprobada — elegí tus turnos*.

**Alternativa conservada:** “Tengo código de invitación” → flujo actual `JoinPoolScreen`.

**Bloqueado por fraude:** no se muestra el listado; copy: *“No podés solicitar ingreso a pools por una baja anterior relacionada con fraude. Contactá al administrador si creés que es un error.”*

### 3.2 Comercio sin pool (web)

**Entrada:** navegación desde `/pools` cuando ningún comercio del usuario tiene pool.

Misma lógica que el rider, usando la dirección geocodificada del comercio. Si el usuario tiene varios comercios, elige cuál solicita ingreso.

### 3.3 Administrador del pool (web)

**Nueva bandeja “Solicitudes de ingreso”** en el workspace del pool:

| Columna | Uso |
|---------|-----|
| Tipo | Comercio / Repartidor |
| Nombre | Identificación |
| Distancia | Respecto al centro del pool |
| Mensaje | Texto libre del solicitante |
| Fecha | Cuándo solicitó |
| Acciones | Aprobar · Rechazar |

**Configuración relacionada** (junto a tope de efectivo / honorarios):

- **Aceptar solicitudes públicas** (`open_for_requests`): interruptor.
- **Máximo de repartidores / comercios** (opcional): al llegar al tope, nuevas solicitudes se rechazan solas.

**Al expulsar un miembro:** el admin elige motivo:

- **Operativo** (no-show, incumplimiento): baja normal; la persona puede volver a solicitar más adelante.
- **Fraude** (efectivo, abandono con CASH, etc.): baja + bloqueo de futuras solicitudes.

---

## 4. Reglas de visibilidad (“pools cercanos”)

Un pool aparece en discovery si cumple **todas**:

1. `active = true`
2. `open_for_requests = true`
3. Tiene centro (`center_latitude/longitude`) y `operation_radius_meters`
4. El solicitante está a distancia ≤ radio operativo del pool
5. Queda cupo para su tipo (rider o comercio), **o** se muestra como “Sin cupo” deshabilitado
6. El solicitante no tiene ya una solicitud `PENDING` a ese pool

**Orden sugerido:** distancia ascendente, luego pools con cupo antes que llenos.

---

## 5. Bloqueo por fraude vs otras bajas

| Origen de la baja | `pool_join_blocked` | ¿Puede usar discovery? |
|-------------------|---------------------|-------------------------|
| Salida voluntaria (`leavePool`) | No | Sí |
| Expulsión admin — operativo | No | Sí (cooldown opcional) |
| Expulsión admin — **fraude** | **Sí** | **No** |
| Bloqueo `cash_settlement_blocked` | No (es operativo dentro del pool) | Solo aplica si sigue en pool |

**Nota:** `cash_settlement_blocked` no es lo mismo que `pool_join_blocked`. Un rider bloqueado por efectivo pero aún en el pool no necesita discovery; uno expulsado por fraude sí necesita una marca distinta.

Eventos de compliance que **podrían** disparar expulsión con motivo fraude (política admin, no automática en v1):

- `ORDER_ABANDONED` con pedido CASH
- Rechazos repetidos de rendición (`CASH_SETTLEMENT_REJECTED`)
- Gracia vencida + reassign (`CASH_SETTLEMENT_GRACE_EXPIRED`)

La **decisión final** sigue siendo del admin al expulsar; el sistema registra el motivo.

---

## 6. Capacidad y rechazo automático

Propuesta de defaults para MVP académico:

| Campo | Default | Comportamiento |
|-------|---------|----------------|
| `max_riders` | `null` (sin tope) | Admin puede fijar ej. 15 |
| `max_businesses` | `null` | Admin puede fijar ej. 10 |
| Conteo | `COUNT(*)` miembros actuales | En tiempo real al solicitar/aprobar |

**Al solicitar:**

- Si hay cupo → `PENDING` (espera admin).
- Si no hay cupo → `AUTO_REJECTED` inmediato; UI: *“Este pool no tiene cupos disponibles para repartidores.”*

**Al aprobar (admin):**

- Revalidar cupo (evitar race si dos admins aprueban en paralelo).
- Si perdió cupo entre medio → 409 al admin.

---

## 7. Relación con flujos existentes

```text
                    ┌─────────────────────┐
                    │  Usuario sin pool   │
                    └──────────┬──────────┘
                               │
              ┌────────────────┴────────────────┐
              ▼                                 ▼
   ┌──────────────────────┐        ┌──────────────────────┐
   │ Tiene invitación     │        │ Discovery (024)      │
   │ token / link         │        │ solicitud + admin    │
   └──────────┬───────────┘        └──────────┬───────────┘
              │                               │
              ▼                               ▼
   ┌──────────────────────┐        ┌──────────────────────┐
   │ Join inmediato       │        │ PENDING → APPROVED │
   │ (003 / web join)     │        │ → mismo vínculo      │
   └──────────┬───────────┘        └──────────┬───────────┘
              │                               │
              └────────────────┬──────────────┘
                               ▼
                    ┌─────────────────────┐
                    │ Miembro del pool    │
                    │ términos + slots    │
                    └─────────────────────┘
```

Endpoints existentes que se reutilizan:

- `assertCoordinatesInsidePoolGeofence`
- `PoolTermsAcceptance`
- `shiftReservationService.reserveAllForJoin` (riders)
- `GET /api/public/pools/{id}/geo` (referencia geográfica; discovery es autenticado)

---

## 8. Copy sugerido (UX)

| Contexto | Texto |
|----------|-------|
| Lista vacía (sin GPS) | *“Activá la ubicación para ver pools cerca tuyo.”* |
| Lista vacía (sin pools) | *“No hay pools con cupo en tu zona. Pedí una invitación a un comercio administrador.”* |
| Solicitud enviada | *“Tu solicitud fue enviada. El administrador del pool la revisará.”* |
| Auto-rechazo | *“{Nombre del pool} no tiene cupos disponibles ahora.”* |
| Aprobada (rider) | *“¡Te aceptaron! Elegí tus turnos para empezar.”* |
| Bloqueado fraude | *“No podés solicitar ingreso por una sanción previa.”* |

---

## 9. Decisiones abiertas

| # | Pregunta | Opciones | Recomendación |
|---|----------|----------|---------------|
| O1 | ¿Rider elige turnos al solicitar o al aprobar? | En solicitud / post-aprobación | **Post-aprobación** (menos fricción; cupo de slots puede cambiar) |
| O2 | ¿Cooldown tras expulsión operativa? | 0 / 7 / 30 días | **0 en MVP**; configurable por pool en fase 2 |
| O3 | ¿Bloqueo fraude es global o por pool? | Global / por pool | **Global** (más simple; evita saltar de pool) |
| O4 | ¿Mostrar pools “llenos” en gris? | Sí / ocultar | **Sí en gris** (transparencia + el admin puede subir cupo) |
| O5 | ¿Expiración de solicitudes PENDING? | 7 días / nunca | **7 días** con job scheduler |

---

## 10. Referencias

- [`gobierno-pool.md`](./gobierno-pool.md) — alta/baja hoy solo por invitación
- [`auth-roles.md`](./auth-roles.md) — un admin no puede unirse a otro pool como comercio
- [`honorario.md`](./honorario.md) §5.11 — escalamiento y bajas
- [`spec 024`](../specs/024-discovery-y-solicitud-join-pool.md) — entregables técnicos
- `loquefalta.md` §0 — join por invitación (ya resuelto; discovery es el siguiente paso de onboarding)
