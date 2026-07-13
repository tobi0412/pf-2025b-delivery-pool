#!/usr/bin/env node
/**
 * Seed para demo de presentación (CABA).
 * 2 comercios, 1 rider sin check-in, pedido Sushi READY (Don Julio manual en web).
 *
 *   npm run seed
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import {
  ADMIN,
  BUSINESS_LIST,
  EMAIL,
  LEGACY_SEED_TAGS,
  ORDERS,
  SEED_REF,
  PASSWORD,
  POOL,
  RICH_POOL,
  RICH_BUSINESSES,
  RICH_RIDERS,
  RIDERS,
  PRIMARY_RIDER_N,
} from './catalog.mjs';
import { seedRichDomain } from './rich-domain.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function parseEnv(file) {
  const vals = {};
  if (!fs.existsSync(file)) return vals;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const i = t.indexOf('=');
    vals[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
  }
  return vals;
}

function parseJdbcUrl(jdbc) {
  const m = jdbc.match(/jdbc:postgresql:\/\/([^:/]+)(?::(\d+))?\/([^?]+)/);
  if (!m) throw new Error(`URL JDBC inválida: ${jdbc}`);
  return { host: m[1], port: Number(m[2] || 5432), database: m[3] };
}

function loadDbConfig() {
  const env = { ...parseEnv(path.join(ROOT, '.env')), ...process.env };
  const jdbc = env.SPRING_DATASOURCE_SEED_URL || env.SPRING_DATASOURCE_URL;
  if (!jdbc) throw new Error('Falta SPRING_DATASOURCE_URL en .env');
  const { host, port, database } = parseJdbcUrl(jdbc);
  const password = env.SPRING_DATASOURCE_PASSWORD;
  const user = env.SPRING_DATASOURCE_USERNAME;

  // El pooler :5432 (session mode) comparte ~15 slots con la API. Los scripts con
  // BEGIN/COMMIT van por conexión directa (db.<ref>.supabase.co) cuando se puede.
  const projectRef = user?.match(/^postgres\.(.+)$/)?.[1];
  if (
    !env.SPRING_DATASOURCE_SEED_URL &&
    host.includes('pooler.supabase.com') &&
    port === 5432 &&
    projectRef
  ) {
    return {
      host: `db.${projectRef}.supabase.co`,
      port: 5432,
      database,
      user: 'postgres',
      password,
      ssl: { rejectUnauthorized: false },
      via: 'direct',
    };
  }

  return {
    host,
    port,
    database,
    user,
    password,
    ssl: { rejectUnauthorized: false },
    via: env.SPRING_DATASOURCE_SEED_URL ? 'seed-url' : 'configured',
  };
}

function artNow() {
  return new Date(
    new Date().toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' }),
  );
}

function addMinutes(d, n) {
  return new Date(d.getTime() + n * 60_000);
}

function sqlTs(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function sqlDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** estimated_ready_time se persiste en UTC (columna sin zona, leída como UTC por la API). */
function sqlTsUtc(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

async function ensureAuthUser(client, { email, password, appRole, fullName }) {
  const existing = await client.query(`select id, encrypted_password from auth.users where email = $1`, [email]);
  let userId;
  if (existing.rows.length) {
    userId = existing.rows[0].id;
    // Evitar re-hashear bf en cada seed (caro y puede pegar statement_timeout en Supabase).
    const passwordOk = await client.query(
      `select (encrypted_password = crypt($2, encrypted_password)) as ok from auth.users where id = $1`,
      [userId, password],
    );
    const needRehash = !passwordOk.rows[0]?.ok;
    if (needRehash) {
      await client.query(
        `update auth.users
         set encrypted_password = crypt($2, gen_salt('bf')),
             email_confirmed_at = coalesce(email_confirmed_at, now()),
             raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
               || jsonb_build_object('app_role', $3::text, 'full_name', $4::text, 'email_verified', true),
             updated_at = now()
         where id = $1`,
        [userId, password, appRole, fullName],
      );
    } else {
      await client.query(
        `update auth.users
         set email_confirmed_at = coalesce(email_confirmed_at, now()),
             raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
               || jsonb_build_object('app_role', $2::text, 'full_name', $3::text, 'email_verified', true),
             updated_at = now()
         where id = $1`,
        [userId, appRole, fullName],
      );
    }
  } else {
    const inserted = await client.query(
      `insert into auth.users (
         instance_id, id, aud, role, email, encrypted_password,
         email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
         created_at, updated_at, confirmation_token, recovery_token,
         email_change_token_new, email_change, email_change_token_current,
         reauthentication_token, is_sso_user, is_anonymous
       ) values (
         '00000000-0000-0000-0000-000000000000', gen_random_uuid(),
         'authenticated', 'authenticated', $1, crypt($2, gen_salt('bf')),
         now(),
         '{"provider":"email","providers":["email"]}'::jsonb,
         jsonb_build_object('app_role', $3::text, 'full_name', $4::text, 'email_verified', true, 'sub', ''),
         now(), now(), '', '', '', '', '', '', false, false
       ) returning id`,
      [email, password, appRole, fullName],
    );
    userId = inserted.rows[0].id;
    await client.query(
      `update auth.users set raw_user_meta_data = raw_user_meta_data || jsonb_build_object('sub', id::text) where id = $1`,
      [userId],
    );
  }
  const ident = await client.query(
    `select id from auth.identities where user_id = $1 and provider = 'email'`,
    [userId],
  );
  if (!ident.rows.length) {
    await client.query(
      `insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
       values (gen_random_uuid(), $1::uuid,
         jsonb_build_object('sub', $1::text, 'email', $2::text, 'email_verified', true, 'phone_verified', false),
         'email', $1::text, now(), now(), now())`,
      [userId, email],
    );
  }
  return userId;
}

async function upsertAdmin(client, authUserId) {
  const email = EMAIL(ADMIN.n);
  const existing = await client.query(`select id from admin_profiles where email = $1`, [email]);
  if (existing.rows.length) {
    await client.query(
      `update admin_profiles set auth_user_id=$2, name=$3, payout_cbu=$4, payout_alias=$5, updated_at=now() where id=$1`,
      [existing.rows[0].id, authUserId, ADMIN.name, ADMIN.payoutCbu, ADMIN.payoutAlias],
    );
    return;
  }
  await client.query(
    `insert into admin_profiles (auth_user_id, email, name, payout_cbu, payout_alias, created_at, updated_at)
     values ($1,$2,$3,$4,$5,now(),now())`,
    [authUserId, email, ADMIN.name, ADMIN.payoutCbu, ADMIN.payoutAlias],
  );
}

async function upsertPool(client, adminAuthUserId, poolDef) {
  const terms = `Reglamento operativo ${poolDef.name}. Turnos con check-in obligatorio. Honorario $${poolDef.hourlyRate}/h. Compensación diaria de efectivo 23:00 ART.`;
  const existing = await client.query(`select id from pools where name = $1`, [poolDef.name]);
  if (existing.rows.length) {
    const id = Number(existing.rows[0].id);
    await client.query(
      `update pools set admin_auth_user_id=$2, cash_limit_default=$3, operation_radius_meters=$4,
         center_latitude=$5, center_longitude=$6, active=true, hourly_rate=$7,
         cost_equal_share_ratio=$8, terms_version='v1', terms_text=$9,
         open_for_requests=true, updated_at=now() where id=$1`,
      [
        id,
        adminAuthUserId,
        poolDef.cashLimitDefault,
        poolDef.radiusMeters,
        poolDef.center.lat,
        poolDef.center.lng,
        poolDef.hourlyRate,
        poolDef.equalShare,
        terms,
      ],
    );
    return id;
  }
  const ins = await client.query(
    `insert into pools (
       name, admin_auth_user_id, cash_limit_default, operation_radius_meters,
       center_latitude, center_longitude, active, hourly_rate, cost_equal_share_ratio,
       terms_version, terms_text, open_for_requests, max_riders, max_businesses, created_at, updated_at
     ) values ($1,$2,$3,$4,$5,$6,true,$7,$8,'v1',$9,true,20,15,now(),now()) returning id`,
    [
      poolDef.name,
      adminAuthUserId,
      poolDef.cashLimitDefault,
      poolDef.radiusMeters,
      poolDef.center.lat,
      poolDef.center.lng,
      poolDef.hourlyRate,
      poolDef.equalShare,
      terms,
    ],
  );
  return Number(ins.rows[0].id);
}

async function upsertBusiness(client, b, poolId, authUserId) {
  const email = EMAIL(b.n);
  const existing = await client.query(`select id from businesses where email = $1`, [email]);
  if (existing.rows.length) {
    const id = Number(existing.rows[0].id);
    await client.query(
      `update businesses set name=$2, phone=$3, address=$4, active=true, latitude=$5, longitude=$6,
         pool_id=$7, auth_user_id=$8, payout_cbu=$9, payout_alias=$10, pool_join_blocked=false where id=$1`,
      [id, b.name, b.phone, b.address, b.lat, b.lng, poolId, authUserId, b.cbu, b.alias],
    );
    return id;
  }
  const ins = await client.query(
    `insert into businesses (name, email, phone, address, active, latitude, longitude, pool_id, auth_user_id, payout_cbu, payout_alias, pool_join_blocked)
     values ($1,$2,$3,$4,true,$5,$6,$7,$8,$9,$10,false) returning id`,
    [b.name, email, b.phone, b.address, b.lat, b.lng, poolId, authUserId, b.cbu, b.alias],
  );
  return Number(ins.rows[0].id);
}

async function upsertRider(client, r, poolId, authUserId, cashLimit = POOL.cashLimitDefault) {
  const email = EMAIL(r.n);
  const alias = `${r.firstName.toLowerCase()}.${r.surname.toLowerCase()}.opt`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/g, 'n');
  const cbu = `0070${String(r.n).padStart(4, '0')}120000${String(r.n).padStart(6, '0')}`.slice(0, 22);
  const existing = await client.query(`select id from riders where email = $1`, [email]);
  if (existing.rows.length) {
    const id = Number(existing.rows[0].id);
    await client.query(
      `update riders set first_name=$2, surname=$3, phone=$4, identification=$5, type=$6, license_plate=$7,
         active=true, latitude=$8, longitude=$9, location_updated_at=now(), pool_id=$10,
         cash_limit=$11, cash_settlement_blocked=false, auth_user_id=$12, payout_cbu=$13, payout_alias=$14
       where id=$1`,
      [
        id,
        r.firstName,
        r.surname,
        r.phone,
        r.dni,
        r.type,
        r.plate,
        r.lat,
        r.lng,
        poolId,
        cashLimit,
        authUserId,
        cbu,
        alias,
      ],
    );
    return id;
  }
  const ins = await client.query(
    `insert into riders (first_name, surname, email, phone, identification, type, license_plate, active,
       latitude, longitude, location_updated_at, pool_id, current_cash_amount, cash_limit,
       cash_settlement_blocked, auth_user_id, payout_cbu, payout_alias, pool_join_blocked)
     values ($1,$2,$3,$4,$5,$6,$7,true,$8,$9,now(),$10,0,$11,false,$12,$13,$14,false) returning id`,
    [
      r.firstName,
      r.surname,
      email,
      r.phone,
      r.dni,
      r.type,
      r.plate,
      r.lat,
      r.lng,
      poolId,
      cashLimit,
      authUserId,
      cbu,
      alias,
    ],
  );
  return Number(ins.rows[0].id);
}

async function canonicalizePoolRoster(client, poolId, canonicalBusinessIds, canonicalRiderId) {
  const bizIds = Object.values(canonicalBusinessIds);
  const detached = { businesses: 0, riders: 0, reservations: 0 };

  const strayRiders = await client.query(
    `select id from riders where pool_id = $1 and id != $2`,
    [poolId, canonicalRiderId],
  );
  const strayRiderIds = strayRiders.rows.map((r) => Number(r.id));
  if (strayRiderIds.length) {
    const delRes = await client.query(
      `delete from shift_reservations where rider_id = any($1::bigint[])`,
      [strayRiderIds],
    );
    detached.reservations += delRes.rowCount;
    const upd = await client.query(
      `update riders set pool_id = null, active = false
       where id = any($1::bigint[])`,
      [strayRiderIds],
    );
    detached.riders += upd.rowCount;
  }

  const strayBiz = await client.query(
    `select id from businesses where pool_id = $1 and id != all($2::bigint[])`,
    [poolId, bizIds],
  );
  const strayBizIds = strayBiz.rows.map((r) => Number(r.id));
  if (strayBizIds.length) {
    const upd = await client.query(
      `update businesses set pool_id = null, active = false where id = any($1::bigint[])`,
      [strayBizIds],
    );
    detached.businesses += upd.rowCount;
  }

  return detached;
}

async function deleteOrdersByIds(client, ids) {
  if (!ids.length) return 0;
  await client.query(`delete from order_incidents where order_id = any($1::bigint[])`, [ids]);
  await client.query(`delete from payments where order_id = any($1::bigint[])`, [ids]);
  await client.query(
    `delete from rider_honorario_adjustments where order_id = any($1::bigint[])`,
    [ids],
  );
  await client.query(`delete from orders where id = any($1::bigint[])`, [ids]);
  return ids.length;
}

async function resetDemoOrders(client, poolId, businessIds) {
  const bizIdList = Object.values(businessIds);
  const byBusiness = await client.query(
    `select o.id from orders o where o.business_id = any($1::bigint[])`,
    [bizIdList],
  );
  const legacyPatterns = [
    `${SEED_REF}:%`,
    ...LEGACY_SEED_TAGS.flatMap((tag) => [
      `${tag}:%`,
      tag,
      `%[${tag}]%`,
      `%${tag}%`,
    ]),
  ];
  const byLegacy = await client.query(
    `select o.id from orders o
     join businesses b on b.id = o.business_id
     where b.pool_id = $1
       and (
         o.notes like any($2::text[])
         or o.description like any($2::text[])
       )`,
    [poolId, legacyPatterns],
  );
  const ids = [...new Set([
    ...byBusiness.rows.map((r) => Number(r.id)),
    ...byLegacy.rows.map((r) => Number(r.id)),
  ])];
  const removed = await deleteOrdersByIds(client, ids);

  await client.query(
    `delete from payments p using riders r
     where p.rider_id = r.id and r.pool_id = $1`,
    [poolId],
  );
  await client.query(`delete from planning_run_snapshots where pool_id = $1`, [poolId]);

  return removed;
}

const DEMO_SHIFT = {
  day: 'MONDAY',
  start: '00:05',
  end: '11:59',
  label: 'Mañana',
};

/** Próximo lunes (hoy si ya es lunes) para la reserva del rider demo. */
function demoMondayServiceDate(now) {
  const d = new Date(now);
  const dow = d.getDay();
  if (dow === 1) return sqlDate(d);
  const daysUntilMonday = dow === 0 ? 1 : 8 - dow;
  const monday = new Date(d);
  monday.setDate(d.getDate() + daysUntilMonday);
  return sqlDate(monday);
}

/** Limpia turnos legacy del rider demo (p. ej. slot "Turno demo" con check-in colgado). */
async function resetPrimaryRiderShifts(client, poolId, riderId) {
  await client.query(
    `delete from shift_reservation_events where rider_id = $1 and pool_id = $2`,
    [riderId, poolId],
  );

  await client.query(
    `delete from shift_reservations
     where rider_id = $1
       and slot_id in (select id from pool_shift_slots where pool_id = $2)`,
    [riderId, poolId],
  );

  const legacySlots = await client.query(
    `select id from pool_shift_slots
     where pool_id = $1
       and day_of_week = $2
       and start_time = $3::time
       and end_time = $4::time
       and label != $5`,
    [poolId, DEMO_SHIFT.day, DEMO_SHIFT.start, DEMO_SHIFT.end, DEMO_SHIFT.label],
  );
  const legacyIds = legacySlots.rows.map((r) => Number(r.id));
  if (!legacyIds.length) return;

  await client.query(`delete from shift_reservations where slot_id = any($1::bigint[])`, [legacyIds]);
  await client.query(
    `delete from pool_shift_slot_exceptions where slot_id = any($1::bigint[])`,
    [legacyIds],
  );
  const del = await client.query(`delete from pool_shift_slots where id = any($1::bigint[])`, [legacyIds]);
  if (del.rowCount) {
    console.log(`  limpiados ${del.rowCount} slots legacy de turno demo`);
  }
}

async function ensureDemoShiftSlot(client, poolId) {
  const found = await client.query(
    `select id from pool_shift_slots where pool_id=$1 and day_of_week=$2 and label=$3`,
    [poolId, DEMO_SHIFT.day, DEMO_SHIFT.label],
  );
  if (found.rows.length) {
    const id = Number(found.rows[0].id);
    await client.query(
      `update pool_shift_slots
       set start_time=$2::time, end_time=$3::time, active=true, updated_at=now()
       where id=$1`,
      [id, DEMO_SHIFT.start, DEMO_SHIFT.end],
    );
    return id;
  }
  const ins = await client.query(
    `insert into pool_shift_slots (pool_id, day_of_week, start_time, end_time, label, max_motorcycles, active, created_at, updated_at)
     values ($1,$2,$3::time,$4::time,$5,12,true,now(),now()) returning id`,
    [poolId, DEMO_SHIFT.day, DEMO_SHIFT.start, DEMO_SHIFT.end, DEMO_SHIFT.label],
  );
  return Number(ins.rows[0].id);
}

async function reserveRiderShift(client, riderId, slotId, now) {
  const serviceDate = demoMondayServiceDate(now);
  const existing = await client.query(
    `select id from shift_reservations where rider_id=$1 and slot_id=$2`,
    [riderId, slotId],
  );
  if (existing.rows.length) {
    await client.query(
      `update shift_reservations set service_date=$2::date, scheduled_start_time=$3::time,
         scheduled_end_time=$4::time, scheduled_label=$5, status='RESERVED',
         checked_in_at=null, checked_out_at=null, updated_at=now() where id=$1`,
      [
        Number(existing.rows[0].id),
        serviceDate,
        DEMO_SHIFT.start,
        DEMO_SHIFT.end,
        DEMO_SHIFT.label,
      ],
    );
    return;
  }
  await client.query(
    `insert into shift_reservations (rider_id, slot_id, service_date, scheduled_start_time, scheduled_end_time,
       scheduled_label, status, checked_in_at, created_at, updated_at)
     values ($1,$2,$3::date,$4::time,$5::time,$6,'RESERVED',null,now(),now())`,
    [riderId, slotId, serviceDate, DEMO_SHIFT.start, DEMO_SHIFT.end, DEMO_SHIFT.label],
  );
}

async function resetPrimaryRider(client, riderId, riderSpec) {
  await client.query(
    `update riders set latitude=$2, longitude=$3, location_updated_at=now(),
       current_cash_amount=0, cash_settlement_blocked=false where id=$1`,
    [riderId, riderSpec.lat, riderSpec.lng],
  );
}

async function insertDemoOrders(client, businessIds, now) {
  const created = [];
  const utcNow = Date.now();
  for (const o of ORDERS) {
    const createdAt = addMinutes(now, -o.minutesAgo);
    // PENDING: ETA en UTC bien en el futuro → el scheduler no auto-promueve a READY.
    // READY: ETA en UTC en el pasado → pedido listo para asignar.
    const readyAtUtc =
      o.status === 'PENDING'
        ? new Date(utcNow + 4 * 60 * 60_000)
        : new Date(utcNow - 20 * 60_000);
    const ins = await client.query(
      `insert into orders (description, destination_address, destination_latitude, destination_longitude,
         status, business_id, rider_id, amount, creation_date, notes, client_phone,
         estimated_ready_time, payment_method, geocode_failed, return_required)
       values ($1,$2,$3,$4,$5,$6,null,$7,$8::timestamp,$9,$10,$11::timestamp,$12,false,false)
       returning id, status`,
      [
        o.description,
        o.destination,
        o.lat,
        o.lng,
        o.status,
        businessIds[o.business],
        o.amount,
        sqlTs(createdAt),
        null,
        o.clientPhone,
        sqlTsUtc(readyAtUtc),
        o.payment,
      ],
    );
    created.push({
      id: Number(ins.rows[0].id),
      key: o.key,
      status: ins.rows[0].status,
    });
  }
  return created;
}

async function verifyOrders(client, businessIds) {
  const bizIdList = Object.values(businessIds);
  const rows = await client.query(
    `select o.description, o.status from orders o where o.business_id = any($1::bigint[]) order by o.id`,
    [bizIdList],
  );
  const sushiSpec = ORDERS.find((x) => x.key === 'sushi');
  const sushi = rows.rows.find((r) => r.description === sushiSpec.description);
  if (!sushi || sushi.status !== 'READY') {
    throw new Error(`Pedido Sushi debería estar READY, está ${sushi?.status ?? 'ausente'}`);
  }
  if (rows.rows.length !== 1) {
    throw new Error(`Esperado 1 pedido seed (Sushi), hay ${rows.rows.length}`);
  }
}

async function assertRichPoolNameSafe(client) {
  const miniEmail = EMAIL(2);
  const rows = await client.query(
    `select p.id from pools p join businesses b on b.pool_id = p.id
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

async function detachStrayRidersFromRichPool(client, richPoolId, richRiderNs) {
  const allowed = new Set(richRiderNs.map((n) => EMAIL(n)));
  allowed.delete(EMAIL(PRIMARY_RIDER_N));

  const miniDetached = await client.query(
    `update riders set pool_id = null, active = false
     where pool_id = $1 and email = $2`,
    [richPoolId, EMAIL(PRIMARY_RIDER_N)],
  );

  const stray = await client.query(
    `select id, email from riders where pool_id = $1`,
    [richPoolId],
  );
  let detached = miniDetached.rowCount;
  for (const row of stray.rows) {
    if (allowed.has(row.email)) continue;
    const delRes = await client.query(
      `delete from shift_reservations where rider_id = $1`,
      [Number(row.id)],
    );
    void delRes;
    const upd = await client.query(
      `update riders set pool_id = null, active = false where id = $1`,
      [Number(row.id)],
    );
    detached += upd.rowCount;
  }
  return detached;
}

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

async function verifyRoster(client, poolId) {
  const biz = await client.query(
    `select count(*)::int as n from businesses where pool_id=$1 and active=true`,
    [poolId],
  );
  const riders = await client.query(
    `select count(*)::int as n from riders where pool_id=$1 and active=true`,
    [poolId],
  );
  if (biz.rows[0].n !== 2 || riders.rows[0].n !== 1) {
    throw new Error(
      `Roster inválido: ${biz.rows[0].n} comercios, ${riders.rows[0].n} riders (esperado 2 y 1)`,
    );
  }
}

function formatConnError(err, db) {
  if (err.code !== 'XX000' || !String(err.message).includes('EMAXCONNSESSION')) {
    return err.message;
  }
  return [
    err.message,
    '',
    'El pooler de sesión de Supabase (:5432) está saturado (~15 conexiones compartidas).',
    'Opciones:',
    '  • ./scripts/optimizer-demo-seed/demo-up.sh seed  (pausa la API y re-seedea)',
    '  • cd api && docker compose stop backend',
    '  • Definir SPRING_DATASOURCE_SEED_URL con la conexión directa (db.<ref>.supabase.co)',
    db.via === 'direct'
      ? '  • Revisar si hay otras sesiones abiertas (IDE, otro docker, etc.)'
      : '  • Este script ya intentó conexión directa; revisá SPRING_DATASOURCE_USERNAME (postgres.<ref>)',
  ].join('\n');
}

async function main() {
  const db = loadDbConfig();
  if (db.via === 'direct') {
    console.log('→ Conexión directa a Supabase (evita límite del pooler :5432)');
  }
  const client = new pg.Client(db);
  try {
    await client.connect();
  } catch (err) {
    console.error('❌', formatConnError(err, db));
    process.exitCode = 1;
    return;
  }
  // Supabase aplica statement_timeout bajo; crypt(bf) + locks del API lo disparan fácil.
  await client.query("SET statement_timeout = '120s'");
  const now = artNow();

  try {
    await client.query('begin');

    console.log('→ Auth + admin');
    const adminAuthId = await ensureAuthUser(client, {
      email: EMAIL(ADMIN.n),
      password: PASSWORD,
      appRole: 'admin',
      fullName: ADMIN.name,
    });
    await upsertAdmin(client, adminAuthId);

    const poolId = await upsertPool(client, adminAuthId, POOL);
    console.log(`→ Pool #${poolId} (${POOL.name})`);

    const businessIds = {};
    for (const b of BUSINESS_LIST) {
      const authId = await ensureAuthUser(client, {
        email: EMAIL(b.n),
        password: PASSWORD,
        appRole: 'business',
        fullName: b.name,
      });
      businessIds[b.key] = await upsertBusiness(client, b, poolId, authId);
      console.log(`  comercio +${b.n} ${b.name}`);
    }

    const primaryRider = RIDERS[0];
    const riderIds = {};
    for (const r of RIDERS) {
      const authId = await ensureAuthUser(client, {
        email: EMAIL(r.n),
        password: PASSWORD,
        appRole: 'rider',
        fullName: `${r.firstName} ${r.surname}`,
      });
      riderIds[r.n] = await upsertRider(client, r, poolId, authId);
      console.log(`  rider +${r.n} ${r.firstName}`);
    }

    const detached = await canonicalizePoolRoster(
      client,
      poolId,
      businessIds,
      riderIds[primaryRider.n],
    );
    if (detached.businesses || detached.riders) {
      console.log(
        `  desvinculados del pool: ${detached.businesses} comercios, ${detached.riders} riders`,
      );
    }

    const removed = await resetDemoOrders(client, poolId, businessIds);
    if (removed) console.log(`  limpiados ${removed} pedidos`);

    await resetPrimaryRider(client, riderIds[primaryRider.n], primaryRider);

    await resetPrimaryRiderShifts(client, poolId, riderIds[primaryRider.n]);
    const slotId = await ensureDemoShiftSlot(client, poolId);
    await reserveRiderShift(client, riderIds[primaryRider.n], slotId, now);

    const orders = await insertDemoOrders(client, businessIds, now);
    console.log(`→ ${orders.length} pedidos demo`);
    for (const o of orders) {
      const spec = ORDERS.find((x) => x.key === o.key);
      console.log(`  #${o.id} ${spec.description} [${o.status}]`);
    }

    await verifyRoster(client, poolId);
    await verifyOrders(client, businessIds);

    await assertRichPoolNameSafe(client);

    const richPoolId = await upsertPool(client, adminAuthId, RICH_POOL);
    console.log(`→ Pool rico #${richPoolId} (${RICH_POOL.name})`);

    const detachedRich = await detachStrayRidersFromRichPool(
      client,
      richPoolId,
      RICH_RIDERS.map((r) => r.n),
    );
    if (detachedRich) {
      console.log(`  desvinculados del pool rico: ${detachedRich} riders (incl. mini +${PRIMARY_RIDER_N})`);
    }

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

    await seedRichDomain(client, {
      poolId: richPoolId,
      poolDef: RICH_POOL,
      businesses: richBusinessRows,
      riders: richRiderRows,
      adminAuthUserId: adminAuthId,
      now,
    });

    await logPoolSummary(client, { miniPoolId: poolId, richPoolId });

    await client.query('commit');
    console.log('\n✅ Demo de presentación lista.');
    console.log('\nPools admin:');
    console.log(`  ${POOL.name} (demo live) + ${RICH_POOL.name} (histórico admin)`);
    console.log('  Si el mini aún se llama Palermo–Belgrano: npm run migrate-mini-pool');
    console.log('\nCredenciales (password: juancruz)');
    console.log(`  Admin:     ${EMAIL(ADMIN.n)}`);
    console.log(`  Don Julio: ${EMAIL(2)}  ← login web (cargar pedido manual a La Boca)`);
    console.log(`  Sushi:     ${EMAIL(3)}  (background, no login)`);
    console.log(`  Rider:     ${EMAIL(4)}  ← app mobile`);
    console.log(`  Rico:      comercios +12..+14, riders +110..+115 (panel admin)`);
    console.log('\nGuión:');
    console.log('  1. Rider +4 check-in en Nuñez → asigna Sushi (P1 Belgrano → E1 San Telmo)');
    console.log('  2. Web +2 crea pedido Don Julio → READY → ruta pasa por P2 (Palermo) camino a E1');
    console.log('  3. Botonera: ⌂ Nuñez · → Saavedra · P1/E1 Sushi · P2/E2 Don Julio (La Boca)');
    console.log(`\n  Dock: cd scripts/optimizer-demo-seed/dock && npm start`);
  } catch (err) {
    await client.query('rollback');
    console.error('❌', formatConnError(err, db));
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main();
