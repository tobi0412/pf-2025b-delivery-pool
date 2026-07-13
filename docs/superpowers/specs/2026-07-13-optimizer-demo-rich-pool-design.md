# Optimizer demo seed — pool rico para admin

**Fecha:** 2026-07-13  
**Estado:** aprobado en brainstorming  

## Objetivo

Extender `scripts/optimizer-demo-seed` para que el mismo administrador tenga:

1. **Pool Norte CABA** — pool mínimo de demostración del flujo de pedidos (sin cambios de guión/dock).
2. **Pool Palermo–Belgrano** — pool con datos de dominio realistas (histórico, pagos, liquidaciones, planning, incidencias) para mostrar el panel admin.

`scripts/seed-demo` **no se borra**; se usa como referencia de generadores y se copia/adapta la lógica rica dentro de `optimizer-demo-seed`.

## Decisiones de producto

| Tema | Decisión |
|------|----------|
| Cantidad de pools ricos | 1: Palermo–Belgrano |
| Comercios excluidos del rico | Don Julio Grill y Sushi Club Belgrano (solo en el mini) |
| Emails | Prefijo `tveslosada+N@itba.edu.ar`; sin colisión con +1…+4 |
| Nombre mini pool | `Pool Norte CABA` (realista, no “demo”) |
| Nombre pool rico | `Pool Palermo–Belgrano` |
| Migración de nombre legacy | Script **aparte**, one-shot; no dentro del seed recurrente |
| `seed-demo` | Se conserva intacto |

## Arquitectura

Mismo admin (`tveslosada+1`) es `admin_auth_user_id` de ambos pools.

```
Admin (+1)
├── Pool Norte CABA          ← demo live (pedidos + dock + rider +4)
│   ├── Don Julio (+2)
│   ├── Sushi Club Belgrano (+3)
│   └── Rider Tomás (+4)
│
└── Pool Palermo–Belgrano    ← panel admin realista
    ├── Café Martínez Palermo (+12)
    ├── Empanadas El Sanjuanino (+13)
    ├── Heladería Cadore (+14)
    └── Riders (+110…+115)
```

### Orden del seed recurrente (`seed.mjs`)

1. Auth + admin  
2. Upsert mini pool por nombre `Pool Norte CABA` + actores + pedidos fijos (flujo actual)  
3. Upsert pool rico por nombre `Pool Palermo–Belgrano` + actores  
4. Wipe **solo** del `pool_id` rico y reseedar dominio rico  

### Guardrail pre-seed rico

Si existe un pool llamado `Pool Palermo–Belgrano` que todavía tiene el comercio mini (`tveslosada+2` / Don Julio), el seed **falla con mensaje claro** pidiendo correr la migración one-shot. No mezcla ni renombra en el seed recurrente.

## Migración one-shot

Archivo: `scripts/optimizer-demo-seed/migrate-mini-pool-name.mjs`

- Busca pool `Pool Palermo–Belgrano` asociado al comercio mini (`tveslosada+2`).
- Lo renombra a `Pool Norte CABA`.
- Si ya es `Pool Norte CABA`: no-op.
- Si no hay legacy: avisa y sale sin crear el pool rico.
- El operador lo corre **una vez** antes del primer seed post-cambio.

## Idempotencia (re-seed / demo down-up)

Evitar duplicados al reiniciar (`demo-up.sh seed`):

| Entidad | Estrategia |
|---------|------------|
| Auth / admin / businesses / riders | Upsert por email |
| Pools | Upsert por nombre fijo (post-migración) |
| Pedidos / incidencias / payments del rico | Delete por `pool_id` (y tag) → insert |
| Liquidaciones / payouts / service payments / honorarios | Delete por `pool_id` → insert |
| Cash compensation cycles / transfers | Delete por `pool_id` → insert |
| Planning snapshots | Delete por `pool_id` → insert |
| Turnos / check-ins del roster rico | Reset scoped al pool rico + tag |
| Mini pool | Limpieza actual (`resetDemoOrders`, `canonicalizePoolRoster` solo del mini) |

Tags:

- Mini: `presentation-demo-2026` (existente)
- Rico: `presentation-rich-2026`

`canonicalizePoolRoster` **solo** aplica al mini; no desvincula actores del pool rico.

## Archivos

```
scripts/optimizer-demo-seed/
  catalog.mjs                 # POOL → Norte CABA; RICH_*; tags; destinos/menú
  seed.mjs                    # orquesta admin → mini → rico
  rich-domain.mjs             # NUEVO: generadores ricos (adaptados de seed-demo)
  migrate-mini-pool-name.mjs  # NUEVO: rename one-shot
  demo-up.sh                  # copy post-seed: 2 pools + tip migración
  dock/                       # sin cambio de flujo
```

`scripts/seed-demo/` permanece como está (referencia / uso legacy).

### Contenido del catálogo rico

Tomado del pool A de `seed-demo/catalog.mjs`, **excluyendo** `n: 10` (Don Julio) y `n: 11` (Sushi):

- Comercios: +12, +13, +14 (mismos datos geográficos/CBU/alias; email `tveslosada`)
- Riders: +110…+115 (pool A)
- Destinos: `DESTINATIONS_A`
- Menú / teléfonos cliente: los de seed-demo

Password: `juancruz` (igual que hoy).

### Dominio rico a generar (`rich-domain.mjs`)

Adaptación de `seed-demo/seed.mjs`:

- Slots almuerzo/cena 7 días + check-ins de hoy + historial ~28 días de eventos de turno  
- Pedidos históricos ~28 días + live mix (estados e incidencias)  
- Payments `CASH_COLLECTED` / `CASH_SETTLED` (rendiciones cruzadas)  
- `planning_run_snapshots`  
- Liquidaciones (3 CLOSED + 1 OPEN) + ciclos de compensación diaria  

Parametrizado por `poolId`, catálogo rico, `RICH_TAG`, y helpers de fecha/SQL ya usados en optimizer-demo-seed.

## Verificación

Al final del seed, loggear por pool:

- id + nombre  
- # comercios, # riders  
- # pedidos (y breakdown básico si es barato)  
- # liquidaciones / ciclos (solo rico)

Smoke manual:

1. Correr migración one-shot (si DB legacy).  
2. `npm run seed` dos veces seguidas → mismos counts, sin duplicar liquidaciones/pedidos.  
3. Login admin → ver **dos** pools; el rico con histórico; el mini con 2 pedidos live.  
4. Login +2 / +4 → flujo demo live intacto (dock).  

## Fuera de alcance

- Borrar o refactorizar `seed-demo` para que importe el módulo nuevo  
- Cambiar dock / guión geográfico del mini  
- Segundo pool rico (Colegiales–Chacarita)  
- Migración automática embebida en `seed.mjs`
