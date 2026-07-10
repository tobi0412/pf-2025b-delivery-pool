#!/usr/bin/env node
/**
 * Seed demo realista para Supabase (Auth + dominio).
 *
 * Uso:
 *   node scripts/seed-demo/seed.mjs
 *
 * Lee SPRING_DATASOURCE_* y APP_SECURITY_SUPABASE_URL desde .env en la raíz.
 * Password de todos: juancruz
 * Emails: jboullosagutierrez+N@itba.edu.ar
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import {
  ADMIN,
  BUSINESSES,
  CLIENT_PHONES,
  DEMO_TAG,
  DESTINATIONS_A,
  DESTINATIONS_B,
  EMAIL,
  MENU_ITEMS,
  PASSWORD,
  POOLS,
  RIDERS,
} from './catalog.mjs';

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

function loadDbConfig() {
  const env = { ...parseEnv(path.join(ROOT, '.env')), ...process.env };
  const jdbc = env.SPRING_DATASOURCE_URL;
  if (!jdbc) throw new Error('Falta SPRING_DATASOURCE_URL en .env');
  const m = jdbc.match(/jdbc:postgresql:\/\/([^:/]+)(?::(\d+))?\/([^?]+)/);
  if (!m) throw new Error(`SPRING_DATASOURCE_URL inválida: ${jdbc}`);
  return {
    host: m[1],
    port: Number(m[2] || 5432),
    database: m[3],
    user: env.SPRING_DATASOURCE_USERNAME,
    password: env.SPRING_DATASOURCE_PASSWORD,
    ssl: { rejectUnauthorized: false },
  };
}

function artNow() {
  return new Date(
    new Date().toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' }),
  );
}

function startOfWeekMonday(d) {
  const x = new Date(d);
  const day = x.getDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function addHours(d, n) {
  return new Date(d.getTime() + n * 3600_000);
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

function localDateTimeArray(d) {
  // Formato que usa Hibernate/Jackson al serializar LocalDateTime (WRITE_DATES_AS_TIMESTAMPS).
  const parts = [
    d.getFullYear(),
    d.getMonth() + 1,
    d.getDate(),
    d.getHours(),
    d.getMinutes(),
  ];
  if (d.getSeconds() !== 0 || d.getMilliseconds() !== 0) {
    parts.push(d.getSeconds());
  }
  return parts;
}

function money(n) {
  return Number(n.toFixed(2));
}

function pick(arr, i) {
  return arr[i % arr.length];
}

function amountFor(i) {
  const base = [5200, 7800, 9400, 11200, 13500, 15800, 18900, 21500, 24800, 27500];
  return money(base[i % base.length] + (i % 7) * 150);
}

async function ensureAuthUser(client, { email, password, appRole, fullName }) {
  const existing = await client.query(`select id from auth.users where email = $1`, [email]);
  let userId;
  if (existing.rows.length) {
    userId = existing.rows[0].id;
    await client.query(
      `update auth.users
       set encrypted_password = crypt($2, gen_salt('bf')),
           email_confirmed_at = coalesce(email_confirmed_at, now()),
           raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
             || jsonb_build_object('app_role', $3::text, 'full_name', $4::text, 'email_verified', true),
           raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
             || '{"provider":"email","providers":["email"]}'::jsonb,
           updated_at = now()
       where id = $1`,
      [userId, password, appRole, fullName],
    );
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
      `update auth.users
       set raw_user_meta_data = raw_user_meta_data || jsonb_build_object('sub', id::text)
       where id = $1`,
      [userId],
    );
  }

  const ident = await client.query(
    `select id from auth.identities where user_id = $1 and provider = 'email'`,
    [userId],
  );
  if (!ident.rows.length) {
    await client.query(
      `insert into auth.identities (
         id, user_id, identity_data, provider, provider_id,
         last_sign_in_at, created_at, updated_at
       ) values (
         gen_random_uuid(), $1::uuid,
         jsonb_build_object('sub', $1::text, 'email', $2::text, 'email_verified', true, 'phone_verified', false),
         'email', $1::text, now(), now(), now()
       )`,
      [userId, email],
    );
  }
  return userId;
}

async function upsertAdmin(client, authUserId) {
  const existing = await client.query(`select id from admin_profiles where auth_user_id = $1`, [
    authUserId,
  ]);
  if (existing.rows.length) {
    await client.query(
      `update admin_profiles
       set email = $2, name = $3, payout_cbu = $4, payout_alias = $5, updated_at = now()
       where id = $1`,
      [existing.rows[0].id, ADMIN.email, ADMIN.name, ADMIN.payoutCbu, ADMIN.payoutAlias],
    );
    return Number(existing.rows[0].id);
  }
  const byEmail = await client.query(`select id from admin_profiles where email = $1`, [ADMIN.email]);
  if (byEmail.rows.length) {
    await client.query(
      `update admin_profiles
       set auth_user_id = $2, name = $3, payout_cbu = $4, payout_alias = $5, updated_at = now()
       where id = $1`,
      [byEmail.rows[0].id, authUserId, ADMIN.name, ADMIN.payoutCbu, ADMIN.payoutAlias],
    );
    return Number(byEmail.rows[0].id);
  }
  const ins = await client.query(
    `insert into admin_profiles (auth_user_id, email, name, payout_cbu, payout_alias, created_at, updated_at)
     values ($1,$2,$3,$4,$5,now(),now()) returning id`,
    [authUserId, ADMIN.email, ADMIN.name, ADMIN.payoutCbu, ADMIN.payoutAlias],
  );
  return Number(ins.rows[0].id);
}

async function upsertPool(client, def, adminAuthUserId) {
  const existing = await client.query(`select id from pools where name = $1`, [def.name]);
  const terms = `Reglamento ${def.name}. Turnos con check-in obligatorio. Honorario horario ${def.hourlyRate} ARS/h. Compensación diaria de efectivo a las 23:00 ART.`;
  if (existing.rows.length) {
    const id = Number(existing.rows[0].id);
    await client.query(
      `update pools set
         admin_auth_user_id = $2,
         cash_limit_default = $3,
         operation_radius_meters = $4,
         center_latitude = $5,
         center_longitude = $6,
         active = true,
         hourly_rate = $7,
         cost_equal_share_ratio = $8,
         terms_version = 'v1-demo',
         terms_text = $9,
         shift_no_show_penalty_amount = 5000,
         shift_late_cancel_penalty_amount = 3000,
         order_abandoned_penalty_amount = 4000,
         penalize_order_abandoned = true,
         daily_cash_compensation_enabled = true,
         daily_cash_compensation_time = '23:00',
         daily_cash_compensation_timezone = 'America/Argentina/Buenos_Aires',
         daily_compensation_grace_hours = 24,
         require_all_inbound_before_payout = true,
         settlement_grace_hours = 24,
         open_for_requests = true,
         max_riders = 20,
         max_businesses = 15,
         updated_at = now()
       where id = $1`,
      [
        id,
        adminAuthUserId,
        def.cashLimitDefault,
        def.radiusMeters,
        def.center.lat,
        def.center.lng,
        def.hourlyRate,
        def.equalShare,
        terms,
      ],
    );
    return id;
  }
  const ins = await client.query(
    `insert into pools (
       name, admin_auth_user_id, cash_limit_default, operation_radius_meters,
       center_latitude, center_longitude, active, hourly_rate, cost_equal_share_ratio,
       terms_version, terms_text,
       shift_no_show_penalty_amount, shift_late_cancel_penalty_amount, order_abandoned_penalty_amount,
       penalize_order_abandoned, daily_cash_compensation_enabled, daily_cash_compensation_time,
       daily_cash_compensation_timezone, daily_compensation_grace_hours, require_all_inbound_before_payout,
       settlement_grace_hours, open_for_requests, max_riders, max_businesses, created_at, updated_at
     ) values (
       $1,$2,$3,$4,$5,$6,true,$7,$8,'v1-demo',$9,
       5000,3000,4000,true,true,'23:00','America/Argentina/Buenos_Aires',24,true,
       24,true,20,15,now(),now()
     ) returning id`,
    [
      def.name,
      adminAuthUserId,
      def.cashLimitDefault,
      def.radiusMeters,
      def.center.lat,
      def.center.lng,
      def.hourlyRate,
      def.equalShare,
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
      `update businesses set
         name=$2, phone=$3, address=$4, active=true, latitude=$5, longitude=$6,
         pool_id=$7, auth_user_id=$8, terms_accepted_at=now(), terms_version_accepted='v1-demo',
         payout_cbu=$9, payout_alias=$10, pool_join_blocked=false
       where id=$1`,
      [id, b.name, b.phone, b.address, b.lat, b.lng, poolId, authUserId, b.cbu, b.alias],
    );
    return id;
  }
  const ins = await client.query(
    `insert into businesses (
       name, email, phone, address, active, latitude, longitude, pool_id, auth_user_id,
       terms_accepted_at, terms_version_accepted, payout_cbu, payout_alias, pool_join_blocked
     ) values ($1,$2,$3,$4,true,$5,$6,$7,$8,now(),'v1-demo',$9,$10,false)
     returning id`,
    [b.name, email, b.phone, b.address, b.lat, b.lng, poolId, authUserId, b.cbu, b.alias],
  );
  return Number(ins.rows[0].id);
}

async function upsertRider(client, r, poolId, authUserId, cashLimit) {
  const email = EMAIL(r.n);
  const existing = await client.query(
    `select id from riders where email = $1 order by id limit 1`,
    [email],
  );
  const alias = `${r.firstName.toLowerCase()}.${r.surname.toLowerCase()}.moto`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/g, 'n');
  const cbu = `0070${String(r.n).padStart(4, '0')}120000${String(r.n).padStart(6, '0')}`.slice(0, 22);
  if (existing.rows.length) {
    const id = Number(existing.rows[0].id);
    await client.query(
      `update riders set
         first_name=$2, surname=$3, phone=$4, identification=$5, type=$6, license_plate=$7,
         active=true, latitude=$8, longitude=$9, location_updated_at=now(), pool_id=$10,
         cash_limit=$11, cash_settlement_blocked=false, auth_user_id=$12,
         terms_accepted_at=now(), terms_version_accepted='v1-demo',
         payout_cbu=$13, payout_alias=$14, pool_join_blocked=false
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
    `insert into riders (
       first_name, surname, email, phone, identification, type, license_plate, active,
       latitude, longitude, location_updated_at, pool_id, current_cash_amount, cash_limit,
       cash_settlement_blocked, auth_user_id, terms_accepted_at, terms_version_accepted,
       payout_cbu, payout_alias, pool_join_blocked
     ) values (
       $1,$2,$3,$4,$5,$6,$7,true,$8,$9,now(),$10,0,$11,false,$12,now(),'v1-demo',$13,$14,false
     ) returning id`,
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

async function ensureShiftSlots(client, poolId) {
  const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
  const templates = [
    { start: '11:30', end: '15:30', label: 'Almuerzo', max: 8 },
    { start: '19:00', end: '23:30', label: 'Cena', max: 10 },
  ];
  const slots = [];
  for (const day of days) {
    for (const t of templates) {
      const found = await client.query(
        `select id from pool_shift_slots
         where pool_id=$1 and day_of_week=$2 and start_time=$3::time and end_time=$4::time`,
        [poolId, day, t.start, t.end],
      );
      if (found.rows.length) {
        slots.push({ id: Number(found.rows[0].id), day, ...t });
        continue;
      }
      const ins = await client.query(
        `insert into pool_shift_slots (
           pool_id, day_of_week, local_date, start_time, end_time, label, max_motorcycles, active, created_at, updated_at
         ) values ($1,$2,null,$3::time,$4::time,$5,$6,true,now(),now()) returning id`,
        [poolId, day, t.start, t.end, t.label, t.max],
      );
      slots.push({ id: Number(ins.rows[0].id), day, ...t });
    }
  }
  return slots;
}

function dayName(d) {
  return ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][d.getDay()];
}

const HISTORY_DAYS = 28;

async function ensureTodayCheckIns(client, poolId, riderIds, slots, now) {
  const todayName = dayName(now);
  const todaySlots = slots.filter((s) => s.day === todayName);
  const dinner = todaySlots.find((s) => s.label === 'Cena') || todaySlots[0];
  if (!dinner) return [];

  await client.query(
    `delete from shift_reservation_events
     where pool_id = $1 and metadata_json like $2`,
    [poolId, `%${DEMO_TAG}%`],
  );

  const reservations = [];
  for (const riderId of riderIds) {
    const existing = await client.query(
      `select id from shift_reservations where rider_id=$1 and slot_id=$2`,
      [riderId, dinner.id],
    );
    let resId;
    if (existing.rows.length) {
      resId = Number(existing.rows[0].id);
      await client.query(
        `update shift_reservations set
           service_date=$2::date, scheduled_start_time=$3::time, scheduled_end_time=$4::time,
           scheduled_label=$5, status='CHECKED_IN',
           checked_in_at=$6::timestamp, checked_out_at=null, end_overrun_penalty_applied=false,
           updated_at=now()
         where id=$1`,
        [
          resId,
          sqlDate(now),
          dinner.start,
          dinner.end,
          dinner.label,
          sqlTs(addHours(now, -2)),
        ],
      );
    } else {
      const ins = await client.query(
        `insert into shift_reservations (
           rider_id, slot_id, service_date, scheduled_start_time, scheduled_end_time,
           scheduled_label, status, checked_in_at, end_overrun_penalty_applied, created_at, updated_at
         ) values ($1,$2,$3::date,$4::time,$5::time,$6,'CHECKED_IN',$7::timestamp,false,now(),now())
         returning id`,
        [
          riderId,
          dinner.id,
          sqlDate(now),
          dinner.start,
          dinner.end,
          dinner.label,
          sqlTs(addHours(now, -2)),
        ],
      );
      resId = Number(ins.rows[0].id);
    }
    reservations.push(resId);

    const eventValues = [];
    const eventParams = [];
    let p = 1;
    for (let d = 1; d <= HISTORY_DAYS; d++) {
      const day = addDays(now, -d);
      // Domingos: ~30% sin turno (más realista)
      if (day.getDay() === 0 && d % 3 === 0) continue;
      const slot = slots.find((s) => s.day === dayName(day) && s.label === 'Cena');
      if (!slot) continue;
      const start = new Date(day);
      start.setHours(19, 5, 0, 0);
      const end = new Date(day);
      end.setHours(23, 10, 0, 0);
      eventValues.push(
        `($${p++},$${p++},$${p++},$${p++}::date,$${p++},'COMPLETED',$${p++}::timestamp,$${p++}::time,$${p++}::time,$${p++},$${p++}::timestamp,$${p++}::timestamp,$${p++})`,
      );
      eventParams.push(
        riderId,
        poolId,
        slot.id,
        sqlDate(day),
        resId,
        sqlTs(end),
        slot.start,
        slot.end,
        slot.label,
        sqlTs(start),
        sqlTs(end),
        JSON.stringify({ source: DEMO_TAG, hours: 4.1 }),
      );
    }
    if (eventValues.length) {
      await client.query(
        `insert into shift_reservation_events (
           rider_id, pool_id, slot_id, service_date, reservation_id, event_type, occurred_at,
           scheduled_start_time, scheduled_end_time, scheduled_label,
           presence_started_at, presence_ended_at, metadata_json
         ) values ${eventValues.join(',')}`,
        eventParams,
      );
    }
  }
  return reservations;
}

async function seedPlanningSnapshots(client, poolId, poolKey, now) {
  await client.query(`delete from planning_run_snapshots where pool_id = $1`, [poolId]);
  const values = [];
  const params = [];
  let p = 1;
  const hours = [12, 14, 20, 22];
  for (let d = 0; d < HISTORY_DAYS; d++) {
    const day = addDays(now, -d);
    for (const h of hours) {
      // Variación creíble: picos de cena peores
      const baseP50 = poolKey === 'A' ? 8.5 : 6.5;
      const baseP95 = poolKey === 'A' ? 18 : 14;
      const rush = h >= 20 ? 1.35 : h === 14 ? 1.1 : 0.9;
      const dayNoise = 1 + ((d * 17 + h) % 7) * 0.04;
      const p50 = Number((baseP50 * rush * dayNoise).toFixed(1));
      const p95 = Number((baseP95 * rush * dayNoise).toFixed(1));
      const ready = poolKey === 'A' ? 4 + ((d + h) % 8) : 2 + ((d + h) % 5);
      const completed = new Date(day);
      completed.setHours(h, 10 + (d % 20), 0, 0);
      values.push(`($${p++},$${p++}::timestamp,$${p++},$${p++},$${p++})`);
      params.push(poolId, sqlTs(completed), p50, p95, ready);
    }
  }
  await client.query(
    `insert into planning_run_snapshots (pool_id, completed_at, wait_p50_minutes, wait_p95_minutes, ready_total)
     values ${values.join(',')}`,
    params,
  );
}

async function clearDemoOrdersForPool(client, poolId) {
  // Solo limpia pedidos marcados de esta seed (idempotencia operativa)
  const orders = await client.query(
    `select o.id from orders o
     join businesses b on b.id = o.business_id
     where b.pool_id = $1 and (o.notes = $2 or o.description like $3)`,
    [poolId, DEMO_TAG, `%[${DEMO_TAG}]%`],
  );
  const ids = orders.rows.map((r) => Number(r.id));
  if (ids.length) {
    await client.query(`delete from order_incidents where order_id = any($1::bigint[])`, [ids]);
    await client.query(`delete from payments where order_id = any($1::bigint[])`, [ids]);
    await client.query(
      `delete from rider_honorario_adjustments where order_id = any($1::bigint[])`,
      [ids],
    );
    await client.query(`delete from orders where id = any($1::bigint[])`, [ids]);
  }
  // Rendiciones (CASH_SETTLED) no tienen order_id: limpiar payments de riders del pool demo
  await client.query(
    `delete from payments p
     using riders r
     where p.rider_id = r.id and r.pool_id = $1`,
    [poolId],
  );
}

async function clearDemoLiquidations(client, poolId) {
  // Estos pools son exclusivos de la seed: limpiamos todo el historial financiero del pool.
  const liqs = await client.query(`select id from liquidations where pool_id=$1`, [poolId]);
  const ids = liqs.rows.map((r) => Number(r.id));
  if (ids.length) {
    await client.query(`delete from rider_payouts where liquidation_id = any($1::bigint[])`, [ids]);
    await client.query(
      `delete from business_service_payments where liquidation_id = any($1::bigint[])`,
      [ids],
    );
    await client.query(
      `delete from rider_honorario_adjustments where liquidation_id = any($1::bigint[])`,
      [ids],
    );
    await client.query(`delete from liquidations where id = any($1::bigint[])`, [ids]);
  }

  const cycles = await client.query(
    `select id from cash_compensation_cycles where pool_id=$1`,
    [poolId],
  );
  const cids = cycles.rows.map((r) => Number(r.id));
  if (cids.length) {
    await client.query(
      `delete from cash_compensation_transfers where cycle_id = any($1::bigint[])`,
      [cids],
    );
    await client.query(`delete from cash_compensation_cycles where id = any($1::bigint[])`, [cids]);
  }
}

async function seedOrdersForPool(client, ctx) {
  const {
    poolKey,
    poolId,
    businesses,
    riders,
    destinations,
    now,
  } = ctx;

  await clearDemoOrdersForPool(client, poolId);

  const orderSpecs = [];

  // ~28 días de histórico (incluye ventana 7d, 30d y período previo para deltas)
  for (let d = 1; d <= HISTORY_DAYS; d++) {
    const day = addDays(now, -d);
    const isWeekend = day.getDay() === 0 || day.getDay() === 6;
    let deliveredCount =
      poolKey === 'A'
        ? isWeekend
          ? 3 + (d % 3)
          : 5 + (d % 4)
        : isWeekend
          ? 1 + (d % 2)
          : 2 + (d % 3);
    // Un cancelado cada ~3 días
    const cancelCount = d % 3 === 0 ? 1 : 0;

    for (let i = 0; i < deliveredCount; i++) {
      const hour = 11 + ((i * 2 + d) % 11); // 11–21
      const created = new Date(day);
      created.setHours(hour, (i * 7) % 60, 0, 0);
      const assigned = addMinutes(created, 18 + (i % 10));
      const picked = addMinutes(assigned, 15 + (i % 8));
      const delivered = addMinutes(picked, 28 + (i % 25));
      orderSpecs.push({
        status: 'DELIVERED',
        created,
        assigned,
        picked,
        delivered,
        cancelled: null,
        bizIdx: (d + i) % businesses.length,
        riderIdx: (d + i) % riders.length,
        payment: (d + i) % 5 === 0 ? 'CARD' : 'CASH',
        live: false,
      });
    }
    for (let i = 0; i < cancelCount; i++) {
      const created = new Date(day);
      created.setHours(13 + i, 20, 0, 0);
      orderSpecs.push({
        status: 'CANCELLED',
        created,
        assigned: null,
        picked: null,
        delivered: null,
        cancelled: addMinutes(created, 25),
        bizIdx: (d + i) % businesses.length,
        riderIdx: 0,
        payment: 'CASH',
        live: false,
      });
    }
  }

  // Semana actual / hoy: mix de estados vivos
  const livePlan =
    poolKey === 'A'
      ? [
          'PENDING',
          'PENDING',
          'READY',
          'READY',
          'ASSIGNED',
          'ASSIGNED',
          'IN_TRAVEL',
          'IN_TRAVEL',
          'DELIVERED',
          'DELIVERED',
          'DELIVERED',
          'CANCELLED',
          'AWAITING_ADDRESS_FIX',
          'RETURNING',
        ]
      : ['PENDING', 'READY', 'ASSIGNED', 'IN_TRAVEL', 'DELIVERED', 'DELIVERED', 'CANCELLED'];

  livePlan.forEach((status, i) => {
    const created = addHours(now, -(i + 1));
    const assigned = ['ASSIGNED', 'IN_TRAVEL', 'DELIVERED', 'AWAITING_ADDRESS_FIX', 'RETURNING'].includes(
      status,
    )
      ? addMinutes(created, 15)
      : null;
    const picked = ['IN_TRAVEL', 'DELIVERED', 'AWAITING_ADDRESS_FIX', 'RETURNING'].includes(status)
      ? addMinutes(assigned || created, 18)
      : null;
    const delivered = status === 'DELIVERED' ? addMinutes(picked || created, 40) : null;
    const cancelled = status === 'CANCELLED' ? addMinutes(created, 30) : null;
    orderSpecs.push({
      status,
      created,
      assigned,
      picked,
      delivered,
      cancelled,
      bizIdx: i % businesses.length,
      riderIdx: i % riders.length,
      payment: i % 3 === 0 ? 'CARD' : 'CASH',
      live: true,
      incident:
        status === 'AWAITING_ADDRESS_FIX'
          ? 'WRONG_ADDRESS'
          : status === 'RETURNING'
            ? 'CLIENT_ABSENT'
            : null,
    });
  });

  const createdOrders = [];
  const cashByRider = new Map(riders.map((r) => [r.id, 0]));

  // Insert en lotes para no demorar tanto
  const BATCH = 40;
  for (let start = 0; start < orderSpecs.length; start += BATCH) {
    const chunk = orderSpecs.slice(start, start + BATCH);
    const values = [];
    const params = [];
    let p = 1;
    for (let i = 0; i < chunk.length; i++) {
      const spec = chunk[i];
      const globalIdx = start + i;
      const biz = businesses[spec.bizIdx];
      const rider =
        ['PENDING', 'READY', 'CANCELLED'].includes(spec.status) && !spec.assigned
          ? null
          : riders[spec.riderIdx];
      const dest = pick(destinations, globalIdx);
      const amount = amountFor(globalIdx + (poolKey === 'A' ? 0 : 50));
      const desc = `${pick(MENU_ITEMS, globalIdx)} [${DEMO_TAG}]`;
      const needsRider = !['PENDING', 'READY', 'CANCELLED'].includes(spec.status);
      values.push(
        `($${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++}::timestamp,$${p++}::timestamp,$${p++}::timestamp,$${p++},$${p++},$${p++}::timestamp,$${p++},$${p++}::timestamp,$${p++}::timestamp,false,$${p++},$${p++},$${p++}::timestamp)`,
      );
      params.push(
        desc,
        dest.address,
        dest.lat,
        dest.lng,
        spec.status,
        biz.id,
        needsRider || rider ? rider?.id ?? null : null,
        amount,
        sqlTs(spec.created),
        spec.assigned ? sqlTs(spec.assigned) : null,
        spec.delivered ? sqlTs(spec.delivered) : null,
        DEMO_TAG,
        pick(CLIENT_PHONES, globalIdx),
        spec.status === 'PENDING' || spec.status === 'READY'
          ? sqlTs(addMinutes(spec.created, 25))
          : null,
        spec.payment,
        spec.picked ? sqlTs(spec.picked) : null,
        spec.cancelled ? sqlTs(spec.cancelled) : null,
        !!spec.status && spec.status === 'RETURNING',
        spec.incident ? 'IN_TRAVEL' : null,
        spec.status === 'AWAITING_ADDRESS_FIX' ? sqlTs(addHours(now, 1)) : null,
      );
      chunk[i]._amount = amount;
      chunk[i]._biz = biz;
      chunk[i]._rider = rider;
    }

    const ins = await client.query(
      `insert into orders (
         description, destination_address, destination_latitude, destination_longitude,
         status, business_id, rider_id, amount, creation_date, assigned_date, delivered_date,
         notes, client_phone, estimated_ready_time, payment_method, picked_up_date, cancelled_date,
         geocode_failed, return_required, pre_incident_status, address_correction_deadline_at
       ) values ${values.join(',')}
       returning id`,
      params,
    );

    for (let i = 0; i < chunk.length; i++) {
      const spec = chunk[i];
      const orderId = Number(ins.rows[i].id);
      const amount = spec._amount;
      const biz = spec._biz;
      const rider = spec._rider;
      createdOrders.push({
        id: orderId,
        ...spec,
        amount,
        businessId: biz.id,
        riderId: rider?.id,
      });

      if (spec.incident && rider) {
        const inc = await client.query(
          `insert into order_incidents (order_id, rider_id, code, notes, created_at)
           values ($1,$2,$3,$4,$5::timestamp) returning id`,
          [
            orderId,
            rider.id,
            spec.incident,
            spec.incident === 'WRONG_ADDRESS'
              ? 'El cliente indica que la dirección no coincide con el edificio.'
              : 'Cliente no atendió el llamado ni el timbre tras 10 minutos.',
            sqlTs(addMinutes(spec.picked || spec.created, 5)),
          ],
        );
        await client.query(`update orders set active_incident_id=$2 where id=$1`, [
          orderId,
          Number(inc.rows[0].id),
        ]);
      }

      if (spec.status === 'DELIVERED' && spec.payment === 'CASH' && rider) {
        // Solo cobro al entregar (como PaymentService.applyCashCollectionOnDelivery).
        // La rendición cruzada se hace después en seedRiderSettlements.
        await client.query(
          `insert into payments (
             rider_id, business_id, order_id, type, amount, status, created_at, confirmed_at
           ) values ($1,$2,$3,'CASH_COLLECTED',$4,'CONFIRMED',$5::timestamp,$5::timestamp)`,
          [rider.id, biz.id, orderId, amount, sqlTs(spec.delivered)],
        );
        cashByRider.set(rider.id, money((cashByRider.get(rider.id) || 0) + amount));
      }
    }
  }

  await seedRiderSettlements(client, {
    orders: createdOrders,
    businesses,
    riders,
    now,
    cashByRider,
  });

  return createdOrders;
}

/**
 * Narrativa realista (informe 62):
 * - La moto cobra en varios locales (CASH_COLLECTED en el origen).
 * - Antes de irse, rinde el efectivo en OTRO local (CASH_SETTLED en el receptor).
 * - Eso genera: locales con cobrado>recibido (admin les paga)
 *              y locales con recibido>cobrado (le pagan al admin).
 * - Con lo que entra al admin se financia lo que sale a los otros.
 */
async function seedRiderSettlements(client, { orders, businesses, riders, now, cashByRider }) {
  const cashOrders = orders.filter(
    (o) => o.status === 'DELIVERED' && o.payment === 'CASH' && o.riderId && o.delivered,
  );

  // Agrupar cobros por rider + día
  const byRiderDay = new Map();
  for (const o of cashOrders) {
    const dayKey = sqlDate(o.delivered);
    const key = `${o.riderId}|${dayKey}`;
    if (!byRiderDay.has(key)) {
      byRiderDay.set(key, {
        riderId: o.riderId,
        dayKey,
        delivered: o.delivered,
        byOrigin: new Map(),
        total: 0,
      });
    }
    const g = byRiderDay.get(key);
    g.byOrigin.set(o.businessId, money((g.byOrigin.get(o.businessId) || 0) + o.amount));
    g.total = money(g.total + o.amount);
  }

  const todayKey = sqlDate(now);
  let pendingCreated = false;

  for (const g of byRiderDay.values()) {
    if (g.total <= 0) continue;

    // Origen principal del día (mayor deuda)
    let topOriginId = businesses[0].id;
    let topOriginAmt = -1;
    for (const [bizId, amt] of g.byOrigin.entries()) {
      if (amt > topOriginAmt) {
        topOriginAmt = amt;
        topOriginId = bizId;
      }
    }

    // Receptor: otro local del pool (rendición cruzada). Preferir el de menor cobro ese día.
    const candidates = businesses.filter((b) => b.id !== topOriginId);
    let settleBiz = candidates[0] || businesses[0];
    let minAmt = Number.POSITIVE_INFINITY;
    for (const b of candidates) {
      const amt = g.byOrigin.get(b.id) || 0;
      if (amt < minAmt) {
        minAmt = amt;
        settleBiz = b;
      }
    }

    const isToday = g.dayKey === todayKey;
    // Histórico: rinden casi todo antes de irse. Hoy: dejan un poco en mano.
    const residual = isToday ? money(Math.min(2500, g.total * 0.08)) : 0;
    const settleAmount = money(g.total - residual);
    if (settleAmount < 1) continue;

    const settleAt = addHours(new Date(`${g.dayKey}T20:30:00`), 0);
    // Una sola rendición PENDING viva para demo
    const makePending = isToday && !pendingCreated && settleAmount > 5000;
    if (makePending) {
      pendingCreated = true;
      const pendingAmt = money(Math.min(settleAmount, 8000));
      const confirmedAmt = money(settleAmount - pendingAmt);
      if (confirmedAmt >= 1) {
        await client.query(
          `insert into payments (
             rider_id, business_id, order_id, type, amount, status, created_at, confirmed_at,
             confirmed_by_business_id, suggested_business_id
           ) values ($1,$2,null,'CASH_SETTLED',$3,'CONFIRMED',$4::timestamp,$4::timestamp,$2,$5)`,
          [g.riderId, settleBiz.id, confirmedAmt, sqlTs(settleAt), topOriginId],
        );
        cashByRider.set(g.riderId, money((cashByRider.get(g.riderId) || 0) - confirmedAmt));
      }
      await client.query(
        `insert into payments (
           rider_id, business_id, order_id, type, amount, status, created_at,
           suggested_business_id
         ) values ($1,$2,null,'CASH_SETTLED',$3,'PENDING',$4::timestamp,$5)`,
        [g.riderId, settleBiz.id, pendingAmt, sqlTs(addMinutes(settleAt, 15)), topOriginId],
      );
      // PENDING no baja current_cash
    } else {
      await client.query(
        `insert into payments (
           rider_id, business_id, order_id, type, amount, status, created_at, confirmed_at,
           confirmed_by_business_id, suggested_business_id
         ) values ($1,$2,null,'CASH_SETTLED',$3,'CONFIRMED',$4::timestamp,$4::timestamp,$2,$5)`,
        [g.riderId, settleBiz.id, settleAmount, sqlTs(settleAt), topOriginId],
      );
      cashByRider.set(g.riderId, money((cashByRider.get(g.riderId) || 0) - settleAmount));
    }
  }

  for (const [riderId, cash] of cashByRider.entries()) {
    await client.query(`update riders set current_cash_amount=$2 where id=$1`, [
      riderId,
      Math.max(0, money(cash)),
    ]);
  }
}

function buildRiderPaySnapshot({
  poolId,
  liquidationId,
  periodStart,
  periodEnd,
  riders,
  businesses,
  hourlyRate,
  equalShare,
  deliveredByBusiness,
  riderCashLeft = new Map(),
}) {
  const hours = 4.1 * 5; // ~5 turnos
  const riderLines = riders.map((r) => {
    const gross = money(hours * hourlyRate);
    const penalties = r === riders[0] ? 3000 : 0;
    const cashComp = money(riderCashLeft.get(r.id) || 0);
    return {
      rider_id: r.id,
      rider_name: `${r.firstName} ${r.surname}`,
      vehicle_type: r.type,
      hours_billed: hours,
      hourly_rate: hourlyRate,
      gross_honorarium: gross,
      penalties_total: penalties,
      bonuses_total: 0,
      cash_compensation: cashComp,
      net_honorarium: money(gross - penalties - cashComp),
      cash_settlement_blocked: false,
      hours_payment_blocked: false,
      slots_completed: 5,
    };
  });
  const poolTotal = money(riderLines.reduce((s, l) => s + l.net_honorarium, 0));
  const nBiz = businesses.length || 1;
  const equalPart = money((poolTotal * equalShare) / nBiz);
  const dynamicPool = money(poolTotal * (1 - equalShare));
  const totalDeliveries = Math.max(
    1,
    [...deliveredByBusiness.values()].reduce((a, b) => a + b, 0),
  );
  const businessLines = businesses.map((b) => {
    const deliveries = deliveredByBusiness.get(b.id) || 0;
    const dynamic = money(dynamicPool * (deliveries / totalDeliveries));
    return {
      business_id: b.id,
      business_name: b.name,
      deliveries_count: deliveries,
      equal_share: equalPart,
      dynamic_share: dynamic,
      total_cost: money(equalPart + dynamic),
    };
  });
  // Ajuste centavos
  const sumBiz = money(businessLines.reduce((s, l) => s + l.total_cost, 0));
  if (businessLines.length && sumBiz !== poolTotal) {
    businessLines[0].total_cost = money(businessLines[0].total_cost + (poolTotal - sumBiz));
  }

  return {
    pool_id: poolId,
    liquidation_id: liquidationId,
    period_start: localDateTimeArray(periodStart),
    period_end: localDateTimeArray(periodEnd),
    pool_total_cost: poolTotal,
    equal_share_ratio: equalShare,
    reconciliation_ok: true,
    hour_policy: 'CHECKED_PRESENCE',
    dynamic_fallback: null,
    riders: riderLines,
    businesses: businessLines,
    adjustments:
      riders.length > 0
        ? [
            {
              id: null,
              rider_id: riders[0].id,
              type: 'PENALTY',
              code: 'SHIFT_LATE_CANCEL',
              amount: 3000,
              order_id: null,
              notes: `${DEMO_TAG}: cancelación tardía de turno`,
            },
          ]
        : [],
  };
}

function buildCashBalanceSnapshot({
  poolId,
  liquidationId,
  periodStart,
  periodEnd,
  businesses,
  cashOrigin,
  cashDest,
}) {
  // Misma fórmula que CashBalanceService.compute (API real):
  // net = recibido − cobrado
  const lines = businesses.map((b) => {
    const origin = cashOrigin.get(b.id) || 0;
    const dest = cashDest.get(b.id) || 0;
    const net = money(dest - origin);
    let action = 'BALANCED';
    if (net > 0.01) action = 'PAY_TO_ADMIN';
    else if (net < -0.01) action = 'RECEIVE_FROM_ADMIN';
    return {
      business_id: b.id,
      business_name: b.name,
      cash_origin_total: origin,
      cash_destination_total: dest,
      service_cost: 0,
      net_balance: net,
      action,
    };
  });
  const totalOrigin = money([...cashOrigin.values()].reduce((a, b) => a + b, 0));
  const totalDest = money([...cashDest.values()].reduce((a, b) => a + b, 0));
  return {
    pool_id: poolId,
    liquidation_id: liquidationId,
    period_start: localDateTimeArray(periodStart),
    period_end: localDateTimeArray(periodEnd),
    lines,
    pool_cash_collected_total: totalOrigin,
    pool_cash_settled_confirmed_total: totalDest,
    reconciliation_ok: Math.abs(totalOrigin - totalDest) <= 0.01,
  };
}

async function loadCashMapsFromPayments(client, poolId, periodStart, periodEnd) {
  const collected = await client.query(
    `select o.business_id::bigint as business_id, coalesce(sum(p.amount),0)::float8 as total
     from payments p
     join orders o on o.id = p.order_id
     join businesses b on b.id = o.business_id
     where b.pool_id = $1
       and p.type = 'CASH_COLLECTED' and p.status = 'CONFIRMED'
       and p.created_at >= $2::timestamp and p.created_at < $3::timestamp
     group by o.business_id`,
    [poolId, sqlTs(periodStart), sqlTs(periodEnd)],
  );
  const settled = await client.query(
    `select p.business_id::bigint as business_id, coalesce(sum(p.amount),0)::float8 as total
     from payments p
     join businesses b on b.id = p.business_id
     where b.pool_id = $1
       and p.type = 'CASH_SETTLED' and p.status = 'CONFIRMED'
       and p.created_at >= $2::timestamp and p.created_at < $3::timestamp
     group by p.business_id`,
    [poolId, sqlTs(periodStart), sqlTs(periodEnd)],
  );
  const cashOrigin = new Map();
  const cashDest = new Map();
  for (const r of collected.rows) cashOrigin.set(Number(r.business_id), money(r.total));
  for (const r of settled.rows) cashDest.set(Number(r.business_id), money(r.total));
  return { cashOrigin, cashDest };
}

async function seedClosedLiquidation(client, ctx, orders, periodStart, periodEnd) {
  const { poolId, poolDef, businesses, riders } = ctx;

  const deliveredInPeriod = orders.filter(
    (o) =>
      o.status === 'DELIVERED' &&
      o.delivered &&
      o.delivered >= periodStart &&
      o.delivered < periodEnd,
  );
  const deliveredByBusiness = new Map(businesses.map((b) => [b.id, 0]));
  for (const o of deliveredInPeriod) {
    deliveredByBusiness.set(o.businessId, (deliveredByBusiness.get(o.businessId) || 0) + 1);
  }

  const { cashOrigin, cashDest } = await loadCashMapsFromPayments(
    client,
    poolId,
    periodStart,
    periodEnd,
  );

  const closedIns = await client.query(
    `insert into liquidations (pool_id, period_start, period_end, status, created_at, closed_at)
     values ($1,$2::timestamp,$3::timestamp,'CLOSED',$4::timestamp,$5::timestamp)
     returning id`,
    [
      poolId,
      sqlTs(periodStart),
      sqlTs(periodEnd),
      sqlTs(addHours(periodEnd, 0.1)),
      sqlTs(addHours(periodEnd, 0.2)),
    ],
  );
  const closedId = Number(closedIns.rows[0].id);

  // cash_compensation en honorarios = efectivo aún en mano del rider en el período
  const riderCashLeft = new Map(riders.map((r) => [r.id, 0]));
  for (const o of deliveredInPeriod) {
    if (o.payment === 'CASH' && o.riderId) {
      riderCashLeft.set(o.riderId, money((riderCashLeft.get(o.riderId) || 0) + o.amount));
    }
  }
  // Restar settled confirmados del rider en el período
  const settledByRider = await client.query(
    `select p.rider_id::bigint as rider_id, coalesce(sum(p.amount),0)::float8 as total
     from payments p
     join riders r on r.id = p.rider_id
     where r.pool_id = $1
       and p.type = 'CASH_SETTLED' and p.status = 'CONFIRMED'
       and p.created_at >= $2::timestamp and p.created_at < $3::timestamp
     group by p.rider_id`,
    [poolId, sqlTs(periodStart), sqlTs(periodEnd)],
  );
  for (const r of settledByRider.rows) {
    const id = Number(r.rider_id);
    riderCashLeft.set(id, money(Math.max(0, (riderCashLeft.get(id) || 0) - Number(r.total))));
  }

  const riderSnap = buildRiderPaySnapshot({
    poolId,
    liquidationId: closedId,
    periodStart,
    periodEnd,
    riders,
    businesses,
    hourlyRate: poolDef.hourlyRate,
    equalShare: poolDef.equalShare,
    deliveredByBusiness,
    riderCashLeft,
  });
  const cashSnap = buildCashBalanceSnapshot({
    poolId,
    liquidationId: closedId,
    periodStart,
    periodEnd,
    businesses,
    cashOrigin,
    cashDest,
  });

  await client.query(
    `update liquidations set honorario_snapshot=$2::jsonb, cash_balance_snapshot=$3::jsonb where id=$1`,
    [closedId, JSON.stringify(riderSnap), JSON.stringify(cashSnap)],
  );

  if (riders[0]) {
    await client.query(
      `insert into rider_honorario_adjustments (
         rider_id, liquidation_id, order_id, type, code, amount, notes, created_at
       ) values ($1,$2,null,'PENALTY','SHIFT_LATE_CANCEL',3000,$3,$4::timestamp)`,
      [
        riders[0].id,
        closedId,
        `${DEMO_TAG}: cancelación tardía`,
        sqlTs(addDays(periodEnd, -2)),
      ],
    );
  }

  for (const line of riderSnap.riders) {
    const paid = line.rider_id !== riders[riders.length - 1]?.id;
    await client.query(
      `insert into rider_payouts (
         liquidation_id, rider_id, amount, status, paid_at, paid_by_auth_user_id,
         proof_storage_key, proof_content_type, proof_uploaded_at, created_at, updated_at
       ) values (
         $1,$2,$3,$4,$5::timestamp,$6,null,null,null,now(),now()
       )`,
      [
        closedId,
        line.rider_id,
        line.net_honorarium,
        paid ? 'PAID' : 'PENDING',
        paid ? sqlTs(addHours(periodEnd, 2)) : null,
        paid ? ctx.adminAuthUserId : null,
      ],
    );
  }

  for (const line of riderSnap.businesses) {
    const status = line.business_id === businesses[0].id ? 'PENDING' : 'APPROVED';
    await client.query(
      `insert into business_service_payments (
         liquidation_id, business_id, amount, status, proof_storage_key, proof_content_type,
         proof_uploaded_at, proof_uploaded_by_auth_user_id, reviewed_at, reviewed_by_auth_user_id,
         created_at, updated_at
       ) values (
         $1,$2,$3,$4,null,null,null,null,$5::timestamp,$6,now(),now()
       )`,
      [
        closedId,
        line.business_id,
        line.total_cost,
        status,
        status === 'APPROVED' ? sqlTs(addHours(periodEnd, 5)) : null,
        status === 'APPROVED' ? ctx.adminAuthUserId : null,
      ],
    );
  }

  return cashSnap;
}

async function buildDailyCashBalanceSnapshot(client, { poolId, periodStart, periodEnd, businesses }) {
  const { cashOrigin, cashDest } = await loadCashMapsFromPayments(
    client,
    poolId,
    periodStart,
    periodEnd,
  );
  return buildCashBalanceSnapshot({
    poolId,
    liquidationId: null,
    periodStart,
    periodEnd,
    businesses,
    cashOrigin,
    cashDest,
  });
}

async function seedLiquidations(client, ctx, orders) {
  const { poolId, businesses, weekStart, now, adminAuthUserId } = ctx;
  await clearDemoLiquidations(client, poolId);

  // 3 liquidaciones CLOSED (semanas -3,-2,-1) + 1 OPEN (actual)
  for (let w = 3; w >= 1; w--) {
    const periodStart = addDays(weekStart, -7 * w);
    const periodEnd = addDays(weekStart, -7 * (w - 1));
    await seedClosedLiquidation(client, ctx, orders, periodStart, periodEnd);
  }

  await client.query(
    `insert into liquidations (pool_id, period_start, period_end, status, created_at)
     values ($1,$2::timestamp,$3::timestamp,'OPEN',$4::timestamp)`,
    [poolId, sqlTs(weekStart), sqlTs(addDays(weekStart, 7)), sqlTs(weekStart)],
  );

  // Ciclos diarios desde payments reales (cobro origen / rendición receptor)
  for (let d = 1; d <= 7; d++) {
    const dayEnd = new Date(now);
    dayEnd.setHours(23, 0, 0, 0);
    const periodEnd = addDays(dayEnd, -d + 1);
    const periodStart = addDays(periodEnd, -1);
    const isOpen = d === 1;

    const cycleSnap = await buildDailyCashBalanceSnapshot(client, {
      poolId,
      periodStart,
      periodEnd,
      businesses,
    });

    const actionable = cycleSnap.lines.filter((l) => Math.abs(l.net_balance) >= 1);
    const hasInbound = actionable.some((l) => l.action === 'PAY_TO_ADMIN');
    const hasOutbound = actionable.some((l) => l.action === 'RECEIVE_FROM_ADMIN');

    let status = 'CLOSED';
    if (isOpen) {
      status = hasInbound ? 'AWAITING_INBOUND' : hasOutbound ? 'AWAITING_OUTBOUND' : 'CLOSED';
    } else if (d === 2) {
      status = hasOutbound || hasInbound ? 'AWAITING_OUTBOUND' : 'CLOSED';
    } else if (d % 3 === 0) {
      status = 'CLOSED_WITH_EXCEPTIONS';
    }

    const cIns = await client.query(
      `insert into cash_compensation_cycles (
         pool_id, period_start, period_end, status, balance_snapshot, created_at, closed_at
       ) values ($1,$2::timestamp,$3::timestamp,$4,$5::jsonb,$6::timestamp,$7::timestamp)
       returning id`,
      [
        poolId,
        sqlTs(periodStart),
        sqlTs(periodEnd),
        status,
        JSON.stringify(cycleSnap),
        sqlTs(periodEnd),
        status === 'CLOSED' || status === 'CLOSED_WITH_EXCEPTIONS'
          ? sqlTs(addHours(periodEnd, 6))
          : null,
      ],
    );
    const cycleId = Number(cIns.rows[0].id);

    // Primero inbound (comercios → admin), luego outbound (admin → comercios)
    const ordered = [
      ...actionable.filter((l) => l.action === 'PAY_TO_ADMIN'),
      ...actionable.filter((l) => l.action === 'RECEIVE_FROM_ADMIN'),
    ];

    for (let i = 0; i < ordered.length; i++) {
      const line = ordered[i];
      const b = businesses.find((x) => x.id === line.business_id);
      if (!b) continue;
      const direction =
        line.action === 'PAY_TO_ADMIN' ? 'BUSINESS_TO_ADMIN' : 'ADMIN_TO_BUSINESS';
      const amount = money(Math.abs(line.net_balance));
      let tStatus = 'PENDING';
      if (status === 'CLOSED' || status === 'CLOSED_WITH_EXCEPTIONS') {
        tStatus = i % 2 === 0 ? 'APPROVED' : 'PAID';
      } else if (status === 'AWAITING_OUTBOUND') {
        // Inbound ya aprobados; outbound pendientes de pago admin
        tStatus = direction === 'BUSINESS_TO_ADMIN' ? 'APPROVED' : 'PENDING';
      }
      // No inventar proof_storage_key: no hay archivo real en storage/local.

      await client.query(
        `insert into cash_compensation_transfers (
           cycle_id, business_id, direction, amount, status,
           proof_storage_key, proof_content_type, proof_uploaded_at, proof_uploaded_by_auth_user_id,
           reviewed_at, reviewed_by_auth_user_id, created_at, updated_at
         ) values (
           $1,$2,$3,$4,$5,
           null,null,null,null,
           $6::timestamp,$7,now(),now()
         )`,
        [
          cycleId,
          b.id,
          direction,
          amount,
          tStatus,
          ['APPROVED', 'PAID'].includes(tStatus) ? sqlTs(addHours(periodEnd, 2)) : null,
          ['APPROVED', 'PAID'].includes(tStatus) ? adminAuthUserId : null,
        ],
      );
    }
  }
}

async function main() {
  const client = new pg.Client(loadDbConfig());
  await client.connect();
  console.log('Conectado a Supabase Postgres');

  const now = artNow();
  const weekStart = startOfWeekMonday(now);

  try {
    await client.query('begin');

    console.log('→ Auth + admin');
    const adminAuthId = await ensureAuthUser(client, {
      email: ADMIN.email,
      password: PASSWORD,
      appRole: 'admin',
      fullName: ADMIN.name,
    });
    await upsertAdmin(client, adminAuthId);

    const poolIds = {};
    for (const p of POOLS) {
      poolIds[p.key] = await upsertPool(client, p, adminAuthId);
      console.log(`→ Pool ${p.name} (#${poolIds[p.key]})`);
    }

    const businessRows = [];
    for (const b of BUSINESSES) {
      const authId = await ensureAuthUser(client, {
        email: EMAIL(b.n),
        password: PASSWORD,
        appRole: 'business',
        fullName: b.name,
      });
      const id = await upsertBusiness(client, b, poolIds[b.pool], authId);
      businessRows.push({ ...b, id, authUserId: authId, email: EMAIL(b.n) });
      console.log(`  comercio ${b.name} (+${b.n}) → #${id}`);
    }

    const riderRows = [];
    for (const r of RIDERS) {
      const authId = await ensureAuthUser(client, {
        email: EMAIL(r.n),
        password: PASSWORD,
        appRole: 'rider',
        fullName: `${r.firstName} ${r.surname}`,
      });
      const poolDef = POOLS.find((p) => p.key === r.pool);
      const id = await upsertRider(client, r, poolIds[r.pool], authId, poolDef.cashLimitDefault);
      riderRows.push({ ...r, id, authUserId: authId, email: EMAIL(r.n) });
      console.log(`  rider ${r.firstName} ${r.surname} (+${r.n}) → #${id}`);
    }

    for (const pool of POOLS) {
      const poolId = poolIds[pool.key];
      const businesses = businessRows.filter((b) => b.pool === pool.key);
      const riders = riderRows.filter((r) => r.pool === pool.key);
      const destinations = pool.key === 'A' ? DESTINATIONS_A : DESTINATIONS_B;

      console.log(`→ Turnos pool ${pool.key}`);
      const slots = await ensureShiftSlots(client, poolId);
      await ensureTodayCheckIns(
        client,
        poolId,
        riders.map((r) => r.id),
        slots,
        now,
      );

      console.log(`→ Pedidos / pagos / incidencias pool ${pool.key}`);
      const orders = await seedOrdersForPool(client, {
        poolKey: pool.key,
        poolId,
        businesses,
        riders,
        destinations,
        now,
      });

      console.log(`→ Planning snapshots pool ${pool.key}`);
      await seedPlanningSnapshots(client, poolId, pool.key, now);

      console.log(`→ Liquidaciones / compensación diaria pool ${pool.key}`);
      await seedLiquidations(
        client,
        {
          poolId,
          poolDef: pool,
          businesses,
          riders,
          weekStart,
          now,
          adminAuthUserId: adminAuthId,
        },
        orders,
      );
    }

    await client.query('commit');
    console.log('\n✅ Seed demo cargada.');
    console.log('\nCredenciales (password: juancruz)');
    console.log(`  Admin:     ${ADMIN.email}`);
    console.log(
      '  Comercios: ' + BUSINESSES.map((b) => `+${b.n}`).join(', ') + ' @itba.edu.ar',
    );
    console.log('  Riders:    ' + RIDERS.map((r) => `+${r.n}`).join(', ') + ' @itba.edu.ar');
    console.log(`  Pools:     ${POOLS.map((p) => p.name).join(' | ')}`);
  } catch (err) {
    await client.query('rollback');
    console.error('❌ Error en seed, rollback:', err);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main();
