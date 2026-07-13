#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWaypoints, EMAIL, FEATURED_ROUTES, PRIMARY_RIDER_N, RIDERS, TRANSIT_WAYPOINTS } from '../catalog.mjs';
import { moveSimulator, setSimulatorLocation } from './simctl.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 4178);
const HOST = process.env.HOST || '0.0.0.0';
const DEVICE = process.env.SIM_DEVICE || 'booted';
const WAYPOINTS = buildWaypoints();
const primaryRider = RIDERS[0];

const state = {
  moving: false,
  label: 'Listo',
  lat: primaryRider.lat,
  lng: primaryRider.lng,
  waypointId: `rider${PRIMARY_RIDER_N}`,
  error: null,
  homeApplied: false,
};

let moveChain = Promise.resolve();

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

async function applyHomeLocation() {
  await setSimulatorLocation(primaryRider.lat, primaryRider.lng, DEVICE);
  state.lat = primaryRider.lat;
  state.lng = primaryRider.lng;
  state.waypointId = `rider${PRIMARY_RIDER_N}`;
  state.label = primaryRider.name;
  state.homeApplied = true;
  state.error = null;
}

async function gotoWaypoint(id, smooth) {
  const target = WAYPOINTS[id];
  if (!target) throw new Error(`Waypoint: ${id}`);
  state.moving = true;
  state.error = null;
  await moveSimulator(
    { lat: state.lat, lng: state.lng },
    { lat: target.lat, lng: target.lng },
    { smooth, device: DEVICE },
  );
  state.lat = target.lat;
  state.lng = target.lng;
  state.waypointId = id;
  state.label = target.label;
  state.moving = false;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);

  if (req.method === 'GET' && url.pathname === '/api/status') {
    return json(res, 200, {
      ...state,
      device: DEVICE,
      riders: RIDERS,
      routes: FEATURED_ROUTES,
      transits: TRANSIT_WAYPOINTS,
      waypoints: WAYPOINTS,
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/init') {
    if (state.moving) return json(res, 409, { error: 'En movimiento' });
    try {
      await applyHomeLocation();
      return json(res, 200, { ok: true, homeApplied: true });
    } catch (e) {
      state.homeApplied = false;
      state.error = e.message;
      return json(res, 500, { error: e.message });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/goto') {
    if (state.moving) return json(res, 409, { error: 'En movimiento' });
    try {
      const body = await readBody(req);
      const id = body.waypointId;
      if (!id || !WAYPOINTS[id]) return json(res, 400, { error: 'waypointId inválido' });
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      moveChain = moveChain
        .then(() => gotoWaypoint(id, body.smooth === true))
        .catch((e) => {
          state.moving = false;
          state.error = e.message;
        });
      return;
    } catch (e) {
      return json(res, 400, { error: e.message });
    }
  }

  if (req.method === 'GET' && url.pathname === '/layout') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(path.join(PUBLIC_DIR, 'layout.html')));
    return;
  }

  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(302, { Location: '/layout' });
    res.end();
    return;
  }

  if (req.method === 'GET' && url.pathname === '/strip') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(path.join(PUBLIC_DIR, 'index.html')));
    return;
  }

  if (req.method === 'GET') {
    const safe = path.normalize(url.pathname).replace(/^(\.\.(\/|\\|$))+/, '');
    const file = path.join(PUBLIC_DIR, safe);
    if (file.startsWith(PUBLIC_DIR) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      const ext = path.extname(file);
      const type =
        ext === '.js' ? 'text/javascript; charset=utf-8'
        : ext === '.css' ? 'text/css; charset=utf-8'
        : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type });
      res.end(fs.readFileSync(file));
      return;
    }
  }

  json(res, 404, { error: 'Not found' });
});

applyHomeLocation().catch((e) => {
  state.homeApplied = false;
  state.error = null;
  console.warn(`⚠️  Dock: simulador sin ubicación inicial (${e.message})`);
});

server.listen(PORT, HOST, () => {
  console.log(`\n📍 Demo layout → http://localhost:${PORT}/layout`);
  console.log(`   (también http://127.0.0.1:${PORT}/layout — usá el mismo host para web y layout)`);
  console.log(`   Panel web a pantalla completa + botonera abajo`);
  console.log(`   Simulador: ventana aparte encima de esta pestaña`);
  console.log(`   Solo botonera: http://localhost:${PORT}/strip?strip=1`);
  console.log(`   Simulador: ${DEVICE}`);
  console.log(`   Rider: ${EMAIL(PRIMARY_RIDER_N)}`);
  console.log(`   Comercio demo web: ${EMAIL(2)}\n`);
});
