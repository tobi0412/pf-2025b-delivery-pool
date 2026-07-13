/**
 * Dominio histórico para Pool Palermo–Belgrano.
 * Idempotente: limpia todo el pool antes de insertar.
 */
import {
  SEED_REF_RICH,
  RICH_POOL,
  RICH_DESTINATIONS,
  RICH_MENU_ITEMS,
  RICH_CLIENT_PHONES,
} from './catalog.mjs';

/** Neto mínimo a pagar a cada moto en liquidación semanal (nunca 0 ni negativo). */
const MIN_RIDER_NET_HONORARIUM = 8000;
/** Horas facturables por turno COMPLETED (alineado con RiderPayService / presencia). */
const HOURS_PER_COMPLETED_SHIFT = 4.1;
/** Mínimo de turnos facturados en liquidaciones cerradas (demo estable). */
const MIN_BILLED_SHIFTS_CLOSED = 4;
/** Rider demo con rendición PENDING opcional (+110 Lucas). */
const PRIMARY_RICH_RIDER_N = 110;
/** Sin residual de efectivo: +114 Diego, +115 Sofía. */
const FULL_SETTLEMENT_RIDER_NS = new Set([114, 115]);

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

function dayName(d) {
  return ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][d.getDay()];
}

const HISTORY_DAYS = 28;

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

const SHIFT_EVENT_INSERT_COLS = `rider_id, pool_id, slot_id, service_date, reservation_id, event_type, occurred_at,
           scheduled_start_time, scheduled_end_time, scheduled_label,
           presence_started_at, presence_ended_at, metadata_json`;

function appendShiftEvent(eventValues, eventParams, row) {
  let p = eventParams.length + 1;
  eventValues.push(
    `($${p++},$${p++},$${p++},$${p++}::date,$${p++},$${p++},$${p++}::timestamp,$${p++}::time,$${p++}::time,$${p++},$${p++}::timestamp,$${p++}::timestamp,$${p++})`,
  );
  eventParams.push(
    row.riderId,
    row.poolId,
    row.slotId,
    row.serviceDate,
    row.reservationId,
    row.eventType,
    sqlTs(row.occurredAt),
    row.slotStart,
    row.slotEnd,
    row.slotLabel,
    row.presenceStartedAt ? sqlTs(row.presenceStartedAt) : null,
    row.presenceEndedAt ? sqlTs(row.presenceEndedAt) : null,
    JSON.stringify(row.metadata),
  );
}

async function flushShiftEvents(client, eventValues, eventParams) {
  if (!eventValues.length) return;
  await client.query(
    `insert into shift_reservation_events (${SHIFT_EVENT_INSERT_COLS}) values ${eventValues.join(',')}`,
    eventParams,
  );
}

async function ensureTodayCheckIns(client, poolId, riderIds, slots, now) {
  const todayName = dayName(now);
  const todaySlots = slots.filter((s) => s.day === todayName);
  const dinner = todaySlots.find((s) => s.label === 'Cena') || todaySlots[0];
  if (!dinner) return [];

  // Re-seed idempotente: no acumular eventos históricos duplicados.
  await client.query(`delete from shift_reservation_events where pool_id = $1`, [poolId]);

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
    const eventMeta = { source: SEED_REF_RICH };

    for (let d = 1; d <= HISTORY_DAYS; d++) {
      const day = addDays(now, -d);
      // Domingos: ~30% sin turno (más realista)
      if (day.getDay() === 0 && d % 3 === 0) continue;
      const slot = slots.find((s) => s.day === dayName(day) && s.label === 'Cena');
      if (!slot) continue;

      const serviceDate = sqlDate(day);
      const start = new Date(day);
      start.setHours(19, 5, 0, 0);
      const end = new Date(day);
      end.setHours(23, 10, 0, 0);

      const bookedAt = addDays(day, -2);
      bookedAt.setHours(10, 30, 0, 0);

      appendShiftEvent(eventValues, eventParams, {
        riderId,
        poolId,
        slotId: slot.id,
        serviceDate,
        reservationId: resId,
        eventType: 'BOOKED',
        occurredAt: bookedAt,
        slotStart: slot.start,
        slotEnd: slot.end,
        slotLabel: slot.label,
        presenceStartedAt: null,
        presenceEndedAt: null,
        metadata: { ...eventMeta, kind: 'booked' },
      });

      // ~7% no-shows: BOOKED sin COMPLETED; evento NO_SHOW para la métrica.
      const noShow = d % 14 === 0;
      if (noShow) {
        const noShowAt = new Date(day);
        noShowAt.setHours(19, 15, 0, 0);
        appendShiftEvent(eventValues, eventParams, {
          riderId,
          poolId,
          slotId: slot.id,
          serviceDate,
          reservationId: resId,
          eventType: 'NO_SHOW',
          occurredAt: noShowAt,
          slotStart: slot.start,
          slotEnd: slot.end,
          slotLabel: slot.label,
          presenceStartedAt: null,
          presenceEndedAt: null,
          metadata: { ...eventMeta, kind: 'no-show' },
        });
        continue;
      }

      appendShiftEvent(eventValues, eventParams, {
        riderId,
        poolId,
        slotId: slot.id,
        serviceDate,
        reservationId: resId,
        eventType: 'COMPLETED',
        occurredAt: end,
        slotStart: slot.start,
        slotEnd: slot.end,
        slotLabel: slot.label,
        presenceStartedAt: start,
        presenceEndedAt: end,
        metadata: { ...eventMeta, kind: 'completed', hours: 4.1 },
      });
    }

    // Hoy: reserva BOOKED (turno en curso / check-in), sin COMPLETED aún.
    const bookedTodayAt = addDays(now, -2);
    bookedTodayAt.setHours(11, 0, 0, 0);
    appendShiftEvent(eventValues, eventParams, {
      riderId,
      poolId,
      slotId: dinner.id,
      serviceDate: sqlDate(now),
      reservationId: resId,
      eventType: 'BOOKED',
      occurredAt: bookedTodayAt,
      slotStart: dinner.start,
      slotEnd: dinner.end,
      slotLabel: dinner.label,
      presenceStartedAt: null,
      presenceEndedAt: null,
      metadata: { ...eventMeta, kind: 'booked-today' },
    });

    await flushShiftEvents(client, eventValues, eventParams);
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

async function clearRichOrders(client, poolId) {
  const orders = await client.query(
    `select o.id from orders o
     join businesses b on b.id = o.business_id
     where b.pool_id = $1`,
    [poolId],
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
  // Rendiciones (CASH_SETTLED) no tienen order_id: limpiar payments de riders del pool
  await client.query(
    `delete from payments p
     using riders r
     where p.rider_id = r.id and r.pool_id = $1`,
    [poolId],
  );
}

async function clearRichLiquidations(client, poolId) {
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
    destinations = RICH_DESTINATIONS,
    menuItems = RICH_MENU_ITEMS,
    clientPhones = RICH_CLIENT_PHONES,
    now,
  } = ctx;

  await clearRichOrders(client, poolId);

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
      const desc = pick(menuItems, globalIdx);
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
        null,
        pick(clientPhones, globalIdx),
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

  const weekStart = startOfWeekMonday(now);
  await reconcileRiderCashForHonorarios(client, {
    poolId,
    riders,
    businesses,
    periodStart: weekStart,
    periodEnd: addDays(weekStart, 7),
    hourlyRate: RICH_POOL.hourlyRate,
    now,
  });

  return createdOrders;
}

async function countCompletedShiftsByRider(client, poolId, periodStart, periodEnd) {
  const rows = await client.query(
    `select e.rider_id::bigint as rider_id, count(*)::int as n
     from shift_reservation_events e
     where e.pool_id=$1 and e.event_type='COMPLETED'
       and e.service_date >= $2::date and e.service_date < $3::date
     group by e.rider_id`,
    [poolId, sqlDate(periodStart), sqlDate(periodEnd)],
  );
  const map = new Map();
  for (const row of rows.rows) map.set(Number(row.rider_id), Number(row.n));
  return map;
}

async function sumRiderCashCollected(client, riderId, periodStart, periodEnd) {
  const row = await client.query(
    `select coalesce(sum(p.amount),0)::float8 as total
     from payments p
     join orders o on o.id = p.order_id
     join businesses b on b.id = o.business_id
     where p.rider_id=$1 and p.type='CASH_COLLECTED' and p.status='CONFIRMED'
       and p.created_at >= $2::timestamp and p.created_at < $3::timestamp`,
    [riderId, sqlTs(periodStart), sqlTs(periodEnd)],
  );
  return money(Number(row.rows[0].total));
}

async function sumRiderCashSettledConfirmed(client, riderId, periodStart, periodEnd) {
  const row = await client.query(
    `select coalesce(sum(p.amount),0)::float8 as total
     from payments p
     join riders r on r.id = p.rider_id
     where p.rider_id=$1 and p.type='CASH_SETTLED' and p.status='CONFIRMED'
       and p.created_at >= $2::timestamp and p.created_at < $3::timestamp`,
    [riderId, sqlTs(periodStart), sqlTs(periodEnd)],
  );
  return money(Number(row.rows[0].total));
}

function riderPenaltyAmount(rider, primaryRiderId) {
  return rider.id === primaryRiderId ? 3000 : 0;
}

function riderBillableHours(completedCount, { minSlots = 0 } = {}) {
  const slots = Math.max(completedCount, minSlots);
  return money(slots * HOURS_PER_COMPLETED_SHIFT);
}

/**
 * Ajusta rendiciones CONFIRMED para que el preview OPEN (RiderPayService) no deje neto ≤ 0.
 * Idempotente en re-seed: corre después de seedRiderSettlements en la semana OPEN.
 */
async function reconcileRiderCashForHonorarios(client, {
  poolId,
  riders,
  businesses,
  periodStart,
  periodEnd,
  hourlyRate,
  now,
}) {
  if (!businesses.length) return;
  const primaryRiderId = riders[0]?.id;
  const completedByRider = await countCompletedShiftsByRider(
    client,
    poolId,
    periodStart,
    periodEnd,
  );
  const todayInPeriod = now >= periodStart && now < periodEnd;
  const settleBiz = businesses[1] || businesses[0];
  const topOriginId = businesses[0].id;
  const settleAt = sqlTs(addMinutes(now, -20));

  for (const rider of riders) {
    let completed = completedByRider.get(rider.id) || 0;
    if (todayInPeriod && completed === 0) completed = 1;
    const hours = riderBillableHours(completed, { minSlots: 1 });
    const gross = money(hours * hourlyRate);
    const penalties = riderPenaltyAmount(rider, primaryRiderId);
    const maxCash = money(Math.max(0, gross - penalties - MIN_RIDER_NET_HONORARIUM));

    const collected = await sumRiderCashCollected(client, rider.id, periodStart, periodEnd);
    const settled = await sumRiderCashSettledConfirmed(client, rider.id, periodStart, periodEnd);
    const left = money(collected - settled);
    if (left <= maxCash) continue;

    const topUp = money(left - maxCash);
    await client.query(
      `insert into payments (
         rider_id, business_id, order_id, type, amount, status, created_at, confirmed_at,
         confirmed_by_business_id, suggested_business_id
       ) values ($1,$2,null,'CASH_SETTLED',$3,'CONFIRMED',$4::timestamp,$4::timestamp,$2,$5)`,
      [rider.id, settleBiz.id, topUp, settleAt, topOriginId],
    );
  }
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
  const riderById = new Map(riders.map((r) => [r.id, r]));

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
    if (o.delivered > g.delivered) g.delivered = o.delivered;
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

    const riderMeta = riderById.get(g.riderId);
    const riderN = riderMeta?.n;
    const isPrimary = riderN === PRIMARY_RICH_RIDER_N;
    const fullSettle = riderN != null && FULL_SETTLEMENT_RIDER_NS.has(riderN);

    const isToday = g.dayKey === todayKey;
    // Histórico: rinden todo. Hoy: residual chico solo en Lucas; Diego/Sofía rinden 100%.
    const residual =
      isToday && !fullSettle && isPrimary ? money(Math.min(2500, g.total * 0.08)) : 0;
    const settleAmount = money(g.total - residual);
    if (settleAmount < 1) continue;

    // Después del último cobro del día (pedidos hasta ~21h).
    const settleAt = addMinutes(g.delivered, 30);
    // Una sola rendición PENDING viva (solo Lucas +110).
    const makePending = isToday && !pendingCreated && settleAmount > 5000 && isPrimary;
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
  completedByRider = new Map(),
  primaryRiderId,
}) {
  const primaryId = primaryRiderId ?? riders[0]?.id;
  const riderLines = riders.map((r) => {
    const completed = completedByRider.get(r.id) || 0;
    const hours = riderBillableHours(completed, { minSlots: MIN_BILLED_SHIFTS_CLOSED });
    const gross = money(hours * hourlyRate);
    const penalties = riderPenaltyAmount(r, primaryId);
    let cashComp = money(riderCashLeft.get(r.id) || 0);
    const maxCashComp = money(Math.max(0, gross - penalties - MIN_RIDER_NET_HONORARIUM));
    if (cashComp > maxCashComp) cashComp = maxCashComp;
    const net = money(Math.max(MIN_RIDER_NET_HONORARIUM, gross - penalties - cashComp));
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
      net_honorarium: net,
      cash_settlement_blocked: false,
      hours_payment_blocked: false,
      slots_completed: Math.max(completed, MIN_BILLED_SHIFTS_CLOSED),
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
              notes: 'Cancelación tardía de turno',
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

  // Tope de efectivo en mano para que el neto de honorarios siempre supere el mínimo.
  const completedByRider = await countCompletedShiftsByRider(
    client,
    poolId,
    periodStart,
    periodEnd,
  );
  for (const r of riders) {
    const completed = completedByRider.get(r.id) || 0;
    const hours = riderBillableHours(completed, { minSlots: MIN_BILLED_SHIFTS_CLOSED });
    const gross = money(hours * poolDef.hourlyRate);
    const penalties = riderPenaltyAmount(r, riders[0]?.id);
    const maxCash = money(Math.max(0, gross - penalties - MIN_RIDER_NET_HONORARIUM));
    const left = riderCashLeft.get(r.id) || 0;
    if (left > maxCash) riderCashLeft.set(r.id, maxCash);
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
    completedByRider,
    primaryRiderId: riders[0]?.id,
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
        'Cancelación tardía de turno',
        sqlTs(addDays(periodEnd, -2)),
      ],
    );
  }

  for (const line of riderSnap.riders) {
    const paid = line.rider_id !== riders[riders.length - 1]?.id;
    const payoutAmount = money(Math.max(MIN_RIDER_NET_HONORARIUM, line.net_honorarium));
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
        payoutAmount,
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
  await clearRichLiquidations(client, poolId);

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

export async function seedRichDomain(client, ctx) {
  const {
    poolId,
    poolDef,
    businesses,
    riders,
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
    },
    orders,
  );

  return { orderCount: orders.length };
}
