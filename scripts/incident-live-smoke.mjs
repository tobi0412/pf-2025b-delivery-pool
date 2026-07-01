#!/usr/bin/env node
/**
 * Smoke E2E de incidencias contra API Docker + Supabase.
 * Uso:
 *   SMOKE_ADMIN_EMAIL=... SMOKE_ADMIN_PASSWORD=... node scripts/incident-live-smoke.mjs
 *
 * Variables opcionales: API_URL, SUPABASE_URL, SUPABASE_ANON_KEY, INTERNAL_SECRET
 */
import { createClient } from '@supabase/supabase-js';

const API_URL = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080').replace(/\/$/, '');
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const INTERNAL_SECRET = process.env.INTERNAL_COMMERCE_REGISTRATION_SECRET;
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD;

const results = [];

function ok(name, detail = '') {
  results.push({ name, pass: true, detail });
  console.log(`✅ ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, detail = '') {
  results.push({ name, pass: false, detail });
  console.error(`❌ ${name}${detail ? ` — ${detail}` : ''}`);
}

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

async function getAdminToken() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Faltan SUPABASE_URL / SUPABASE_ANON_KEY');
  }
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error('Definí SMOKE_ADMIN_EMAIL y SMOKE_ADMIN_PASSWORD (usuario admin del pool)');
  }
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data, error } = await sb.auth.signInWithPassword({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
  });
  if (error || !data.session?.access_token) {
    throw new Error(`Login Supabase falló: ${error?.message || 'sin token'}`);
  }
  return data.session.access_token;
}

async function findAssignableOrder(token) {
  const list = await api('/api/orders', { token });
  if (list.status !== 200 || !Array.isArray(list.json)) return null;
  return list.json.find((o) => o.status === 'IN_TRAVEL' && o.rider?.id)
    || list.json.find((o) => o.status === 'ASSIGNED' && o.rider?.id)
    || null;
}

async function main() {
  console.log(`API: ${API_URL}`);

  const health = await api('/health');
  if (health.status !== 200) {
    fail('health', `HTTP ${health.status}`);
    process.exit(1);
  }
  ok('health', health.json?.status || 'running');

  let token;
  try {
    token = await getAdminToken();
    ok('auth admin', ADMIN_EMAIL);
  } catch (e) {
    fail('auth admin', e.message);
    summarize();
    process.exit(1);
  }

  const order = await findAssignableOrder(token);
  if (!order) {
    fail('pedido base', 'No hay pedido ASSIGNED/IN_TRAVEL con rider. Creá uno manualmente para smoke completo.');
    summarize();
    process.exit(1);
  }
  ok('pedido base', `#${order.id} status=${order.status}`);

  if (order.status !== 'IN_TRAVEL') {
    const travel = await api(`/api/orders/${order.id}/status`, {
      method: 'PATCH',
      token,
      body: { status: 'IN_TRAVEL' },
    });
    if (travel.status >= 400) {
      fail('pasar a IN_TRAVEL', `HTTP ${travel.status} ${travel.json?.message || ''}`);
    } else {
      ok('pasar a IN_TRAVEL');
      order.status = 'IN_TRAVEL';
    }
  }

  const incident = await api(`/api/orders/${order.id}/incidents`, {
    method: 'POST',
    token,
    body: { code: 'WRONG_ADDRESS', notes: 'Smoke live test' },
  });
  if (incident.status !== 200) {
    fail('report WRONG_ADDRESS', `HTTP ${incident.status} ${incident.json?.message || JSON.stringify(incident.json)}`);
    summarize();
    process.exit(1);
  }
  ok('report WRONG_ADDRESS', incident.json?.code);

  const after = await api(`/api/orders/${order.id}`, { token });
  if (after.status === 200 && after.json?.status === 'AWAITING_ADDRESS_FIX') {
    ok('estado AWAITING_ADDRESS_FIX', after.json?.incident_code || '');
  } else {
    fail('estado AWAITING_ADDRESS_FIX', `got ${after.json?.status} — ${after.json?.message || ''}`);
  }

  summarize();
  process.exit(results.some((r) => !r.pass) ? 1 : 0);
}

function summarize() {
  const passed = results.filter((r) => r.pass).length;
  console.log(`\n--- ${passed}/${results.length} checks OK ---`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
