import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Coordinates } from '../services/geocoding.service';
import type { RouteCoordinate, RouteStep } from '../services/route.service';
import { distanceMeters } from './geofence';
import { formatManeuverInstruction, navigationStepsForDisplay } from './route-instructions';

type MciName = keyof typeof MaterialCommunityIcons.glyphMap;

const ADVANCE_MANEUVER_M = 32;
const GPS_HEADING_MIN_SPEED_MS = 1.2;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Rumbo en grados (0 = norte, sentido horario). */
export function bearingDegrees(from: Coordinates, to: Coordinates): number {
  const φ1 = toRad(from.latitude);
  const φ2 = toRad(to.latitude);
  const Δλ = toRad(to.longitude - from.longitude);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x =
    Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Distancia legible para el próximo giro (estilo Waze/Maps). */
export function formatDistanceAhead(meters: number): string {
  if (!Number.isFinite(meters) || meters < 40) return 'Ahora';
  if (meters < 100) {
    const rounded = Math.max(10, Math.round(meters / 10) * 10);
    return `${rounded} m`;
  }
  if (meters < 1000) {
    const rounded = Math.round(meters / 50) * 50;
    return `${rounded} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

/** Texto corto de maniobra para el banner. */
export function shortManeuverLine(
  type?: string,
  modifier?: string,
  streetName?: string,
): string {
  if (type === 'arrive') {
    return streetName?.trim() ? `Llegás a ${streetName.trim()}` : 'Llegás al destino';
  }
  if (type === 'roundabout' || type === 'rotary') {
    const mod = modifier ? ` ${modifier}` : '';
    return `En la rotonda${mod}`;
  }
  if (modifier) {
    const mod =
      modifier === 'right'
        ? 'a la derecha'
        : modifier === 'left'
          ? 'a la izquierda'
          : modifier === 'straight'
            ? 'recto'
            : modifier === 'slight right'
              ? 'levemente a la derecha'
              : modifier === 'slight left'
                ? 'levemente a la izquierda'
                : modifier === 'sharp right'
                  ? 'fuerte a la derecha'
                  : modifier === 'sharp left'
                    ? 'fuerte a la izquierda'
                    : modifier === 'uturn'
                      ? 'en U'
                      : modifier;
    if (type === 'turn' || type === 'fork' || type === 'roundabout turn') {
      const street = streetName?.trim();
      return street ? `Girá ${mod} por ${street}` : `Girá ${mod}`;
    }
    if (type === 'merge' || type === 'on ramp' || type === 'off ramp') {
      return `Continuá ${mod}`;
    }
  }
  if (streetName?.trim()) return `Continuá por ${streetName.trim()}`;
  return formatManeuverInstruction(type, modifier, streetName);
}

export function metersToManeuver(rider: Coordinates, step: RouteStep): number {
  if (step.location) return distanceMeters(rider, step.location);
  return Math.max(0, step.distance);
}

export function pickActiveStepIndex(steps: RouteStep[], rider: Coordinates | null): number {
  if (!rider || steps.length === 0) return 0;
  for (let i = 0; i < steps.length; i++) {
    const loc = steps[i].location;
    if (!loc) return i;
    if (distanceMeters(rider, loc) > ADVANCE_MANEUVER_M) return i;
  }
  return Math.max(0, steps.length - 1);
}

export type NavGuidance = {
  stepIndex: number;
  activeStep: RouteStep;
  distanceToManeuverM: number;
  distanceToManeuverLabel: string;
  maneuverLine: string;
  thenLine: string | null;
  /** Línea completa para compatibilidad: "En 200 m, girá a la derecha" */
  instruction: string;
  maneuverType?: string;
  maneuverModifier?: string;
};

export function buildNavGuidance(
  steps: RouteStep[],
  rider: Coordinates | null,
): NavGuidance | null {
  const display = navigationStepsForDisplay(steps);
  if (display.length === 0) return null;

  const stepIndex = rider ? pickActiveStepIndex(display, rider) : 0;
  const activeStep = display[stepIndex] ?? display[0];
  const distanceToManeuverM = rider ? metersToManeuver(rider, activeStep) : activeStep.distance;
  const distanceToManeuverLabel = formatDistanceAhead(distanceToManeuverM);
  const maneuverLine = shortManeuverLine(
    activeStep.maneuverType,
    activeStep.maneuverModifier,
    activeStep.streetName,
  );

  const nextStep = display[stepIndex + 1];
  const thenLine = nextStep
    ? shortManeuverLine(nextStep.maneuverType, nextStep.maneuverModifier, nextStep.streetName)
    : null;

  const instruction =
    distanceToManeuverLabel === 'Ahora'
      ? maneuverLine
      : `En ${distanceToManeuverLabel}, ${maneuverLine.charAt(0).toLowerCase()}${maneuverLine.slice(1)}`;

  return {
    stepIndex,
    activeStep,
    distanceToManeuverM,
    distanceToManeuverLabel,
    maneuverLine,
    thenLine,
    instruction,
    maneuverType: activeStep.maneuverType,
    maneuverModifier: activeStep.maneuverModifier,
  };
}

/** Punto más adelante en la polyline para orientar el mapa. */
export function bearingAlongPolyline(
  polyline: RouteCoordinate[],
  rider: Coordinates,
  lookAheadMeters = 50,
): number | null {
  if (polyline.length < 2) return null;

  let bestIdx = 0;
  let bestD = Infinity;
  for (let i = 0; i < polyline.length; i++) {
    const d = distanceMeters(rider, polyline[i]);
    if (d < bestD) {
      bestD = d;
      bestIdx = i;
    }
  }

  let acc = 0;
  for (let i = bestIdx; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const segLen = distanceMeters(a, b);
    if (segLen < 0.5) continue;
    if (acc + segLen >= lookAheadMeters) {
      const t = (lookAheadMeters - acc) / segLen;
      const ahead: Coordinates = {
        latitude: a.latitude + t * (b.latitude - a.latitude),
        longitude: a.longitude + t * (b.longitude - a.longitude),
      };
      return bearingDegrees(rider, ahead);
    }
    acc += segLen;
  }

  const last = polyline[polyline.length - 1];
  return bearingDegrees(rider, last);
}

export function resolveNavHeading(
  rider: Coordinates,
  target: Coordinates | null,
  polyline: RouteCoordinate[] | null,
  gpsHeading?: number,
  speedMs?: number,
): number {
  if (
    gpsHeading != null &&
    Number.isFinite(gpsHeading) &&
    gpsHeading >= 0 &&
    (speedMs == null || speedMs >= GPS_HEADING_MIN_SPEED_MS)
  ) {
    return gpsHeading;
  }
  const along = polyline?.length ? bearingAlongPolyline(polyline, rider) : null;
  if (along != null) return along;
  if (target) return bearingDegrees(rider, target);
  return 0;
}

export function maneuverIconName(type?: string, modifier?: string): MciName {
  if (type === 'arrive') return 'flag-checkered';
  if (type === 'roundabout' || type === 'rotary') return 'rotate-right';
  if (type === 'depart' || type === 'continue') return 'arrow-up';
  if (modifier === 'left' || modifier === 'slight left' || modifier === 'sharp left') {
    return 'arrow-left-top';
  }
  if (modifier === 'right' || modifier === 'slight right' || modifier === 'sharp right') {
    return 'arrow-right-top';
  }
  if (modifier === 'uturn') return 'arrow-u-left-top';
  if (type === 'turn' || type === 'fork') return 'arrow-right-top';
  return 'navigation-variant';
}
