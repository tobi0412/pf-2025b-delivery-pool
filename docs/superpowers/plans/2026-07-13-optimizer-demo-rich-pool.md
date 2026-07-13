# Optimizer demo rich admin pool — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extender `optimizer-demo-seed` con un segundo pool rico (Palermo–Belgrano) para el admin, manteniendo el mini pool de demo live renombrado a Pool Norte CABA, con re-seed idempotente y migración one-shot aparte.

**Architecture:** `catalog.mjs` define mini + rico; `seed.mjs` orquesta admin → mini → guardrail → rico; `rich-domain.mjs` porta los generadores de `seed-demo/seed.mjs` parametrizados por pool/tag; `migrate-mini-pool-name.mjs` renombra el legacy una sola vez. Sin commits automáticos — el usuario decide cuándo commitear.

**Tech Stack:** Node ESM, `pg`, Supabase Postgres (mismas vars `SPRING_DATASOURCE_*` que el seed actual)

**Design spec:** `docs/superpowers/specs/2026-07-13-optimizer-demo-rich-pool-design.md`

**Commits:** NO crear commits en esta implementación salvo que el usuario lo pida explícitamente.

---

## File map

| File | Responsibility |
|------|----------------|
| `scripts/optimizer-demo-seed/catalog.mjs` | Mini pool → `Pool Norte CABA`; exports `RICH_*`, tags, destinos/menú |
| `scripts/optimizer-demo-seed/rich-domain.mjs` | **Create** — wipe + seed dominio rico (copia adaptada de seed-demo) |
| `scripts/optimizer-demo-seed/migrate-mini-pool-name.mjs` | **Create** — rename one-shot legacy → Norte CABA |
| `scripts/optimizer-demo-seed/seed.mjs` | Orquesta mini + guardrail + rico; logs de verificación |
| `scripts/optimizer-demo-seed/package.json` | Scripts `seed` + `migrate-mini-pool` |
| `scripts/optimizer-demo-seed/demo-up.sh` | Copy post-start: 2 pools + tip migración |
| `scripts/seed-demo/**` | **No tocar** |

---

### Task 1: Actualizar `catalog.mjs` (mini rename + catálogo rico)

**Files:**
- Modify: `scripts/optimizer-demo-seed/catalog.mjs`

- [ ] **Step 1: Renombrar mini pool y actualizar header**

Cambiar el comentario de cabecera y:

```js
export const DEMO_TAG = 'presentation-demo-2026';
export const RICH_TAG = 'presentation-rich-2026';

export const POOL = {
  name: 'Pool Norte CABA',
  center: { lat: -34.575, lng: -58.42 },
  radiusMeters: 12000,
  hourlyRate: 12000,
  cashLimitDefault: 150000,
  equalShare: 0.5,
};

export const RICH_POOL = {
  name: 'Pool Palermo–Belgrano',
  center: { lat: -34.5875, lng: -58.425 },
  radiusMeters: 8000,
  hourlyRate: 12000,
  cashLimitDefault: 150000,
  equalShare: 0.5,
};
```

Dejar `BUSINESS_LIST`, `ORDERS`, `RIDERS` (mini) como están; solo cambia el nombre del pool.

- [ ] **Step 2: Agregar catálogo rico (sin Don Julio / Sushi)**

Copiar de `scripts/seed-demo/catalog.mjs` los comercios `n: 12, 13, 14` y riders `n: 110..115`, más `DESTINATIONS_A`, `MENU_ITEMS`, y ampliar `CLIENT_PHONES` si hace falta. Exportar:

```js
/** Comercios del pool rico (Palermo–Belgrano sin Don Julio/Sushi). */
export const RICH_BUSINESSES = [
  {
    n: 12,
    name: 'Café Martínez Palermo',
    phone: '1148034412',
    address: 'Honduras 5273, Palermo, C1414 Buenos Aires',
    lat: -34.5889,
    lng: -58.4305,
    cbu: '0110599520000012345678',
    alias: 'martinez.palermo',
  },
  {
    n: 13,
    name: 'Empanadas El Sanjuanino',
    phone: '1147719088',
    address: 'Posadas 1515, Recoleta, C1112 Buenos Aires',
    lat: -34.5897,
    lng: -58.3875,
    cbu: '0140009701000098765432',
    alias: 'sanjuanino.emp',
  },
  {
    n: 14,
    name: 'Heladería Cadore',
    phone: '1148125560',
    address: 'Av. Corrientes 1695, San Nicolás, C1042 Buenos Aires',
    lat: -34.6041,
    lng: -58.3912,
    cbu: '0290000010000055512345',
    alias: 'cadore.helados',
  },
];

export const RICH_RIDERS = [
  { n: 110, firstName: 'Tomás', surname: 'Benítez', phone: '1155011101', dni: '38451201', type: 'MOTORCYCLE', plate: 'AB123CD', lat: -34.585, lng: -58.422 },
  { n: 111, firstName: 'Camila', surname: 'Ruiz', phone: '1155011102', dni: '40122887', type: 'BIKE', plate: null, lat: -34.589, lng: -58.428 },
  { n: 112, firstName: 'Nicolás', surname: 'Acosta', phone: '1155011103', dni: '37221994', type: 'MOTORCYCLE', plate: 'AC456EF', lat: -34.582, lng: -58.431 },
  { n: 113, firstName: 'Valentina', surname: 'Mora', phone: '1155011104', dni: '41556772', type: 'MOTORCYCLE', plate: 'AD789GH', lat: -34.591, lng: -58.419 },
  { n: 114, firstName: 'Diego', surname: 'Farías', phone: '1155011105', dni: '35881220', type: 'CAR', plate: 'AE012IJ', lat: -34.578, lng: -58.435 },
  { n: 115, firstName: 'Sofía', surname: 'Paredes', phone: '1155011106', dni: '42334118', type: 'BIKE', plate: null, lat: -34.586, lng: -58.441 },
];

export const RICH_DESTINATIONS = [
  { address: 'Av. Santa Fe 3200, Palermo, CABA', lat: -34.5828, lng: -58.4112 },
  { address: 'Scalabrini Ortiz 2100, Palermo, CABA', lat: -34.5881, lng: -58.4155 },
  { address: 'Av. Libertador 5500, Palermo, CABA', lat: -34.5675, lng: -58.4308 },
  { address: 'Juramento 1800, Belgrano, CABA', lat: -34.5622, lng: -58.4521 },
  { address: 'Cabildo 1700, Belgrano, CABA', lat: -34.5668, lng: -58.4495 },
  { address: 'Arenales 2400, Recoleta, CABA', lat: -34.5925, lng: -58.3988 },
  { address: 'Thames 1600, Palermo Soho, CABA', lat: -34.5889, lng: -58.4322 },
  { address: 'Av. Córdoba 4500, Palermo, CABA', lat: -34.5962, lng: -58.4215 },
];

export const RICH_MENU_ITEMS = [
  'Hamburguesa completa + papas',
  'Pizza muzzarella grande',
  'Combo sushi 20 piezas',
  'Milanesa napolitana con guarnición',
  'Ensalada César + limonada',
  'Empanadas x12 surtidas',
  'Bife de chorizo para 2',
  'Helado 1kg + toppings',
  'Café con medialunas x6',
  'Burger doble cheddar',
  'Ramen miso + gyozas',
  'Tarta de verdura + ensalada',
];

export const RICH_CLIENT_PHONES = [
  '1156789012',
  '1167890123',
  '1145678901',
  '1178901234',
  '1134567890',
  '1189012345',
  '1123456789',
  '1190123456',
];
```

Emails siguen siendo `EMAIL(n)` → `tveslosada+${n}@itba.edu.ar` (ya exportado).

- [ ] **Step 3: Verificar sintaxis**

Run: `node --check scripts/optimizer-demo-seed/catalog.mjs`  
Expected: exit 0

---

### Task 2: Script de migración one-shot

**Files:**
- Create: `scripts/optimizer-demo-seed/migrate-mini-pool-name.mjs`
- Modify: `scripts/optimizer-demo-seed/package.json`

- [ ] **Step 1: Crear `migrate-mini-pool-name.mjs`**

Reutilizar el mismo `parseEnv` / `loadDbConfig` que `seed.mjs` (copiar las funciones; no importar desde seed para evitar side-effects de `main()`).

```js
#!/usr/bin/env node
/**
 * One-shot: renombra el mini pool legacy "Pool Palermo–Belgrano" → "Pool Norte CABA"
 * si todavía tiene el comercio Don Julio (tveslosada+2).
 *
 *   npm run migrate-mini-pool
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { EMAIL, POOL } from './catalog.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const LEGACY_NAME = 'Pool Palermo–Belgrano';
const TARGET_NAME = POOL.name; // Pool Norte CABA
const MINI_BUSINESS_EMAIL = EMAIL(2);

// ... copiar parseEnv + loadDbConfig desde seed.mjs ...

async function main() {
  const db = loadDbConfig();
  const client = new pg.Client(db);
  await client.connect();
  try {
    const already = await client.query(`select id, name from pools where name = $1`, [TARGET_NAME]);
    if (already.rows.length) {
      console.log(`✅ Ya existe "${TARGET_NAME}" (#${already.rows[0].id}). Nada que hacer.`);
      return;
    }

    const legacy = await client.query(
      `select p.id, p.name
       from pools p
       join businesses b on b.pool_id = p.id
       where p.name = $1 and b.email = $2`,
      [LEGACY_NAME, MINI_BUSINESS_EMAIL],
    );

    if (!legacy.rows.length) {
      console.warn(
        `⚠️  No encontré pool legacy "${LEGACY_NAME}" con comercio ${MINI_BUSINESS_EMAIL}.`,
      );
      console.warn('   Si es DB limpia, podés seguir con npm run seed (creará Pool Norte CABA).');
      return;
    }

    const id = Number(legacy.rows[0].id);
    await client.query(`update pools set name = $2, updated_at = now() where id = $1`, [
      id,
      TARGET_NAME,
    ]);
    console.log(`✅ Pool #${id} renombrado: "${LEGACY_NAME}" → "${TARGET_NAME}"`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('❌', err);
  process.exitCode = 1;
});
```

- [ ] **Step 2: Agregar script npm**

En `package.json`:

```json
{
  "scripts": {
    "seed": "node seed.mjs",
    "migrate-mini-pool": "node migrate-mini-pool-name.mjs"
  }
}
```

- [ ] **Step 3: Check sintaxis**

Run: `node --check scripts/optimizer-demo-seed/migrate-mini-pool-name.mjs`  
Expected: exit 0

---

### Task 3: Crear `rich-domain.mjs` (wipe + generadores)

**Files:**
- Create: `scripts/optimizer-demo-seed/rich-domain.mjs`
- Reference (solo lectura): `scripts/seed-demo/seed.mjs`

- [ ] **Step 1: Crear el módulo con helpers + API pública**

El archivo exporta una sola entrada:

```js
/**
 * Dominio rico para Pool Palermo–Belgrano (adaptado de scripts/seed-demo/seed.mjs).
 * Idempotente: wipe por pool_id + RICH_TAG antes de insertar.
 */
import {
  RICH_TAG,
  RICH_POOL,
  RICH_DESTINATIONS,
  RICH_MENU_ITEMS,
  RICH_CLIENT_PHONES,
} from './catalog.mjs';

export async function seedRichDomain(client, ctx) {
  const {
    poolId,
    poolDef, // RICH_POOL
    businesses, // rows con { id, ...RICH_BUSINESSES }
    riders, // rows con { id, ...RICH_RIDERS }
    adminAuthUserId,
    now,
  } = ctx;

  const weekStart = startOfWeekMonday(now);

  await clearRichLiquidations(client, poolId);
  await clearRichOrders(client, poolId);

  console.log(`→ Turnos pool rico #${poolId}`);
  const slots = await ensureShiftSlots(client, poolId);
  await ensureTodayCheckIns(client, poolId, riders.map((r) => r.id), slots, now);

  console.log(`→ Pedidos / pagos / incidencias pool rico`);
  const orders = await seedOrdersForPool(client, {
    poolKey: 'A',
    poolId,
    businesses,
    riders,
    destinations: RICH_DESTINATIONS,
    menuItems: RICH_MENU_ITEMS,
    clientPhones: RICH_CLIENT_PHONES,
    demoTag: RICH_TAG,
    now,
  });

  console.log(`→ Planning snapshots pool rico`);
  await seedPlanningSnapshots(client, poolId, 'A', now);

  console.log(`→ Liquidaciones / compensación diaria pool rico`);
  await seedLiquidations(
    client,
    {
      poolId,
      poolDef,
      businesses,
      riders,
      weekStart,
      now,
      adminAuthUserId,
      demoTag: RICH_TAG,
    },
    orders,
  );

  return { orderCount: orders.length };
}
```

- [ ] **Step 2: Portar funciones desde `seed-demo/seed.mjs`**

Copiar y adaptar estas funciones (mismos SQL; cambiar `DEMO_TAG` por parámetro/`RICH_TAG`):

| Función en seed-demo | Notas de adaptación |
|----------------------|---------------------|
| `startOfWeekMonday`, `addDays`, `addHours`, `addMinutes`, `sqlTs`, `sqlDate`, `money`, `pick`, `amountFor`, `dayName` | Helpers locales |
| `ensureShiftSlots` (~393–421) | Igual |
| `ensureTodayCheckIns` (~429–530) | Metadata/`DEMO_TAG` → `RICH_TAG` |
| `seedPlanningSnapshots` (~532–560) | Igual; `poolKey` fijo `'A'` |
| `clearDemoOrdersForPool` → `clearRichOrders` | Usar `RICH_TAG` en notes/description; borrar payments de riders del pool |
| `clearDemoLiquidations` → `clearRichLiquidations` | Igual, por `pool_id` |
| `seedOrdersForPool` (~620–862) | Inyectar `demoTag`, `menuItems`, `clientPhones`, `destinations` desde args (no imports de seed-demo catalog) |
| `seedRiderSettlements` (~872–973) | Igual |
| `buildRiderPaySnapshot`, `buildCashBalanceSnapshot`, `loadCashMapsFromPayments` | Igual |
| `seedClosedLiquidation`, `buildDailyCashBalanceSnapshot`, `seedLiquidations` | Igual |

Reglas al portar:

1. **No** importar desde `scripts/seed-demo/`.
2. Toda marca de demo en orders/events usa `RICH_TAG` (`presentation-rich-2026`).
3. `clearRichOrders` / `clearRichLiquidations` **solo** filtran por `pool_id` del rico (nunca el mini).
4. En `seedOrdersForPool`, description: `` `${menuItem} [${demoTag}]` `` y `notes: demoTag`.

- [ ] **Step 3: Check sintaxis**

Run: `node --check scripts/optimizer-demo-seed/rich-domain.mjs`  
Expected: exit 0

---

### Task 4: Guardrail + upsert pool rico + wire en `seed.mjs`

**Files:**
- Modify: `scripts/optimizer-demo-seed/seed.mjs`
- Modify: `scripts/optimizer-demo-seed/catalog.mjs` (imports ya hechos en Task 1)

- [ ] **Step 1: Actualizar imports y `upsertPool` para aceptar definición**

Hoy `upsertPool(client, adminAuthUserId)` usa `POOL` fijo. Generalizar:

```js
import {
  ADMIN,
  BUSINESS_LIST,
  DEMO_TAG,
  EMAIL,
  ORDERS,
  PASSWORD,
  POOL,
  RICH_POOL,
  RICH_BUSINESSES,
  RICH_RIDERS,
  RICH_TAG,
  RIDERS,
  orderNotes,
} from './catalog.mjs';
import { seedRichDomain } from './rich-domain.mjs';

async function upsertPool(client, adminAuthUserId, poolDef) {
  const terms = `Reglamento operativo ${poolDef.name}. Turnos con check-in obligatorio. Honorario $${poolDef.hourlyRate}/h. Compensación diaria de efectivo 23:00 ART.`;
  const existing = await client.query(`select id from pools where name = $1`, [poolDef.name]);
  // ... mismo update/insert que hoy, usando poolDef.* en lugar de POOL.*
}
```

Reemplazar llamadas mini: `upsertPool(client, adminAuthId, POOL)`.

- [ ] **Step 2: Agregar guardrail**

```js
async function assertRichPoolNameSafe(client) {
  const miniEmail = EMAIL(2);
  const rows = await client.query(
    `select p.id
     from pools p
     join businesses b on b.pool_id = p.id
     where p.name = $1 and b.email = $2`,
    [RICH_POOL.name, miniEmail],
  );
  if (rows.rows.length) {
    throw new Error(
      `El pool "${RICH_POOL.name}" (#${rows.rows[0].id}) todavía tiene el comercio mini (${miniEmail}). ` +
        `Corré primero: npm run migrate-mini-pool`,
    );
  }
}
```

- [ ] **Step 3: Extender `upsertBusiness` / `upsertRider` para el rico**

Reusar las funciones actuales (ya upsert por email). Para riders ricos, pasar `cashLimit` desde `RICH_POOL.cashLimitDefault` (hoy `upsertRider` del optimizer no recibe cashLimit — agregar parámetro opcional como en seed-demo):

```js
async function upsertRider(client, r, poolId, authUserId, cashLimit = 150000) {
  // ... existing fields ...
  // en insert/update setear cash_limit = cashLimit
}
```

- [ ] **Step 4: En `main()`, después del commit-path del mini, seedear el rico**

Insertar **dentro del mismo `begin`/`commit`**, después de `verifyOrders` del mini y **antes** del `commit`:

```js
    await assertRichPoolNameSafe(client);

    const richPoolId = await upsertPool(client, adminAuthId, RICH_POOL);
    console.log(`→ Pool rico #${richPoolId} (${RICH_POOL.name})`);

    const richBusinessRows = [];
    for (const b of RICH_BUSINESSES) {
      const authId = await ensureAuthUser(client, {
        email: EMAIL(b.n),
        password: PASSWORD,
        appRole: 'business',
        fullName: b.name,
      });
      const id = await upsertBusiness(client, b, richPoolId, authId);
      richBusinessRows.push({ ...b, id, authUserId: authId });
      console.log(`  comercio rico +${b.n} ${b.name} → #${id}`);
    }

    const richRiderRows = [];
    for (const r of RICH_RIDERS) {
      const authId = await ensureAuthUser(client, {
        email: EMAIL(r.n),
        password: PASSWORD,
        appRole: 'rider',
        fullName: `${r.firstName} ${r.surname}`,
      });
      const id = await upsertRider(
        client,
        r,
        richPoolId,
        authId,
        RICH_POOL.cashLimitDefault,
      );
      richRiderRows.push({ ...r, id, authUserId: authId });
      console.log(`  rider rico +${r.n} ${r.firstName} → #${id}`);
    }

    // Importante: canonicalizePoolRoster SOLO se llamó para el mini arriba.
    // No llamarlo para el rico.

    const richStats = await seedRichDomain(client, {
      poolId: richPoolId,
      poolDef: RICH_POOL,
      businesses: richBusinessRows,
      riders: richRiderRows,
      adminAuthUserId: adminAuthId,
      now,
    });

    await logPoolSummary(client, {
      miniPoolId: poolId,
      richPoolId,
      richOrderCount: richStats.orderCount,
    });
```

- [ ] **Step 5: `logPoolSummary`**

```js
async function logPoolSummary(client, { miniPoolId, richPoolId }) {
  for (const [label, id] of [
    ['Mini', miniPoolId],
    ['Rico', richPoolId],
  ]) {
    const pool = await client.query(`select name from pools where id=$1`, [id]);
    const biz = await client.query(
      `select count(*)::int as n from businesses where pool_id=$1`,
      [id],
    );
    const riders = await client.query(
      `select count(*)::int as n from riders where pool_id=$1`,
      [id],
    );
    const orders = await client.query(
      `select count(*)::int as n from orders o
       join businesses b on b.id = o.business_id where b.pool_id=$1`,
      [id],
    );
    console.log(
      `\n${label} #${id} ${pool.rows[0].name}: ${biz.rows[0].n} comercios, ${riders.rows[0].n} riders, ${orders.rows[0].n} pedidos`,
    );
  }
  const liq = await client.query(
    `select count(*)::int as n from liquidations where pool_id=$1`,
    [richPoolId],
  );
  const cycles = await client.query(
    `select count(*)::int as n from cash_compensation_cycles where pool_id=$1`,
    [richPoolId],
  );
  console.log(`  rico liquidaciones=${liq.rows[0].n} ciclos=${cycles.rows[0].n}`);
}
```

Actualizar el bloque final de credenciales/guión: mencionar ambos pools y `npm run migrate-mini-pool`.

- [ ] **Step 6: Check sintaxis**

Run: `node --check scripts/optimizer-demo-seed/seed.mjs`  
Expected: exit 0

---

### Task 5: Actualizar `demo-up.sh` copy

**Files:**
- Modify: `scripts/optimizer-demo-seed/demo-up.sh` (bloque `cmd_start` / heredoc final ~301–324)

- [ ] **Step 1: Extender el mensaje post-start**

Agregar líneas (sin cambiar orquestación):

```
  Pools admin  : Pool Norte CABA (demo live) + Pool Palermo–Belgrano (histórico)
  Migración    : si el mini aún se llama Palermo–Belgrano:
                 cd scripts/optimizer-demo-seed && npm run migrate-mini-pool
```

Mantener logins +2/+4 y dock igual.

---

### Task 6: Verificación idempotente (manual / smoke)

**Prerrequisitos:** `.env` con `SPRING_DATASOURCE_*`; si la DB tiene el mini con nombre viejo, correr migración primero.

- [ ] **Step 1: Migración (si aplica)**

```bash
cd scripts/optimizer-demo-seed && npm run migrate-mini-pool
```

Expected: `✅ Pool #N renombrado...` **o** `Ya existe "Pool Norte CABA"` **o** warning de DB limpia.

- [ ] **Step 2: Seed #1**

```bash
# Si la API está levantada y satura el pooler, pausarla primero (como demo-up.sh seed):
# (cd api && docker compose stop backend) || true
cd scripts/optimizer-demo-seed && npm run seed
```

Expected:
- Mini: 2 comercios, 1 rider, 2 pedidos
- Rico: 3 comercios, 6 riders, decenas/cientos de pedidos, liquidaciones > 0, ciclos > 0
- Sin error de guardrail

Anotar counts del log (`rico ... pedidos=X liquidaciones=Y ciclos=Z`).

- [ ] **Step 3: Seed #2 (idempotencia)**

Correr de nuevo `npm run seed`.  
Expected: mismos counts (±0) en el summary; no crece el número de liquidaciones/ciclos/pedidos del rico.

- [ ] **Step 4: Guardrail (opcional, solo si podés simular)**

Si temporalmente renombrás el mini de vuelta a `Pool Palermo–Belgrano` con Don Julio adentro, el seed debe fallar pidiendo `migrate-mini-pool`. No hace falta en el happy path.

- [ ] **Step 5: Smoke UI**

1. Admin `tveslosada+1` / `juancruz` → ve 2 pools; rico con métricas/histórico.  
2. Comercio `+2` + rider `+4` → flujo live intacto.  
3. Dock sin cambios de waypoints.

---

## Spec coverage checklist

| Requisito spec | Task |
|----------------|------|
| Mini → Pool Norte CABA | 1, 4 |
| Rico Palermo–Belgrano sin Don Julio/Sushi | 1, 4 |
| Emails tveslosada +12..+14 / +110..+115 | 1, 4 |
| Migración one-shot aparte | 2 |
| Guardrail si legacy no migrado | 4 |
| Dominio rico (orders/payments/liq/planning/shifts) | 3 |
| Wipe pool-scoped idempotente | 3, 6 |
| canonicalize solo mini | 4 |
| seed-demo intacto | (no tasks lo tocan) |
| demo-up copy | 5 |
| Logs de verificación | 4, 6 |

---

## Execution handoff

Plan listo en `docs/superpowers/plans/2026-07-13-optimizer-demo-rich-pool.md`.

**Opciones de ejecución:**

1. **Subagent-Driven (recomendado)** — un subagente por task, review entre tasks  
2. **Inline Execution** — ejecutar las tasks en esta sesión con checkpoints  

¿Cuál preferís? (Sin commits hasta que digas lo contrario.)
