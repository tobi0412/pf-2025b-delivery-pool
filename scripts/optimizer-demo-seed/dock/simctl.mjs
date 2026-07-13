import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export async function setSimulatorLocation(lat, lng, device) {
  await execFileAsync('xcrun', ['simctl', 'location', device, 'set', `${lat},${lng}`]);
}

export async function moveSimulator(from, to, { smooth = false, device, stepMs = 1200, steps = 4 } = {}) {
  if (!smooth) {
    await setSimulatorLocation(to.lat, to.lng, device);
    return;
  }
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await setSimulatorLocation(
      from.lat + (to.lat - from.lat) * t,
      from.lng + (to.lng - from.lng) * t,
      device,
    );
    await new Promise((r) => setTimeout(r, stepMs));
  }
}
