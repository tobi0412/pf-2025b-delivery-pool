#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DELIVERIES, DEVICE, WAYPOINTS } from './coordinates.mjs';
import { moveSimulator } from './simctl.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 4177);

/** @type {{ moving: boolean, label: string, lat: number, lng: number, waypointId: string | null, error: string | null }} */
const state = {
  moving: false,
  label: WAYPOINTS.rider.label,
  lat: WAYPOINTS.rider.lat,
  lng: WAYPOINTS.rider.lng,
  waypointId: 'rider',
  error: null,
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

function enqueueMove(task) {
  moveChain = moveChain.then(task).catch((err) => {
    state.moving = false;
    state.error = err?.message || String(err);
    console.error('[demo-ui]', state.error);
  });
  return moveChain;
}

async function gotoWaypoint(waypointId, smooth = true) {
  const target = WAYPOINTS[waypointId];
  if (!target) throw new Error(`Waypoint desconocido: ${waypointId}`);

  state.moving = true;
  state.error = null;
  state.label = `Moviendo → ${target.label}`;

  const from = { lat: state.lat, lng: state.lng };
  const to = { lat: target.lat, lng: target.lng };
  await moveSimulator(from, to, { smooth });
  state.lat = target.lat;
  state.lng = target.lng;
  state.waypointId = target.id;
  state.label = target.label;
  state.moving = false;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);

  if (req.method === 'GET' && url.pathname === '/api/status') {
    return json(res, 200, {
      ...state,
      device: DEVICE,
      deliveries: DELIVERIES,
      waypoints: WAYPOINTS,
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/goto') {
    if (state.moving) return json(res, 409, { error: 'Ya hay un movimiento en curso' });
    try {
      const body = await readBody(req);
      const waypointId = body.waypointId;
      const smooth = body.smooth !== false;
      if (!waypointId || !WAYPOINTS[waypointId]) {
        return json(res, 400, { error: 'waypointId inválido' });
      }
      res.writeHead(202, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ accepted: true, waypointId }));
      void enqueueMove(() => gotoWaypoint(waypointId, smooth));
      return;
    } catch (e) {
      return json(res, 400, { error: e.message });
    }
  }

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    const file = path.join(PUBLIC_DIR, 'index.html');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(file));
    return;
  }

  json(res, 404, { error: 'Not found' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n🎛️  Botonera demo iOS Simulator`);
  console.log(`   http://127.0.0.1:${PORT}`);
  console.log(`   Simulador: ${DEVICE}`);
  console.log(`   Rider: jboullosagutierrez+110@itba.edu.ar\n`);
});
