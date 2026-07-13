import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DEVICE, INTERPOLATE_STEPS, STEP_MS } from './coordinates.mjs';

const execFileAsync = promisify(execFile);

export async function setSimulatorLocation(lat, lng, device = DEVICE) {
  await execFileAsync('xcrun', ['simctl', 'location', device, 'set', String(lat), String(lng)]);
}

export function interpolate(from, to, steps = INTERPOLATE_STEPS) {
  const points = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    points.push({
      lat: from.lat + (to.lat - from.lat) * t,
      lng: from.lng + (to.lng - from.lng) * t,
    });
  }
  return points;
}

export async function moveSimulator(from, to, { smooth = true, device = DEVICE } = {}) {
  if (!smooth) {
    await setSimulatorLocation(to.lat, to.lng, device);
    return;
  }
  const points = interpolate(from, to);
  for (const p of points) {
    await setSimulatorLocation(p.lat, p.lng, device);
    await sleep(STEP_MS);
  }
  await setSimulatorLocation(to.lat, to.lng, device);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
