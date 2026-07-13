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
