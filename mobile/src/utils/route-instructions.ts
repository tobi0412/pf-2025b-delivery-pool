import type { Coordinates } from '../services/geocoding.service';
import type { RouteStep } from '../services/route.service';
import { distanceMeters } from './geofence';

const MANEUVER_ES: Record<string, string> = {
  depart: 'Salí hacia',
  arrive: 'Llegás a',
  turn: 'Girá',
  'new name': 'Continuá por',
  merge: 'Incorporarte a',
  'on ramp': 'Tomá la rampa',
  'off ramp': 'Salí en la rampa',
  fork: 'En la bifurcación',
  'end of road': 'Al final de la calle',
  continue: 'Continuá',
  roundabout: 'En la rotonda',
  rotary: 'En la rotonda',
  'roundabout turn': 'En la rotonda',
};

const MODIFIER_ES: Record<string, string> = {
  left: 'a la izquierda',
  right: 'a la derecha',
  straight: 'recto',
  'slight left': 'levemente a la izquierda',
  'slight right': 'levemente a la derecha',
  'sharp left': 'fuerte a la izquierda',
  'sharp right': 'fuerte a la derecha',
  uturn: 'en U',
};

export function formatManeuverInstruction(
  type?: string,
  modifier?: string,
  streetName?: string,
): string {
  if (!type) return 'Seguí la ruta indicada';
  const base = MANEUVER_ES[type] ?? 'Continuá';
  const mod = modifier ? MODIFIER_ES[modifier] : '';
  const street = streetName?.trim();
  if (type === 'arrive') {
    return street ? `${base} ${street}` : 'Llegás al destino';
  }
  if (mod && street) return `${base} ${mod} por ${street}`;
  if (mod) return `${base} ${mod}`;
  if (street) return `${base} por ${street}`;
  return base;
}

/** Salta el paso de salida si existe. */
export function navigationStepsForDisplay(steps: RouteStep[]): RouteStep[] {
  if (steps.length <= 1) return steps;
  const first = steps[0];
  if (first.instruction.toLowerCase().includes('head') || first.maneuverType === 'depart') {
    return steps.slice(1);
  }
  return steps;
}

export function pickActiveStepIndex(
  steps: RouteStep[],
  rider: Coordinates | null,
): number {
  if (!rider || steps.length === 0) return 0;
  for (let i = 0; i < steps.length; i++) {
    const loc = steps[i].location;
    if (!loc) continue;
    if (distanceMeters(rider, loc) > 40) return i;
  }
  return Math.max(0, steps.length - 1);
}
