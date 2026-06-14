import {
  bearingDegrees,
  formatDistanceAhead,
  shortManeuverLine,
  metersToManeuver,
  pickActiveStepIndex,
  buildNavGuidance,
  bearingAlongPolyline,
  resolveNavHeading,
  maneuverIconName,
} from '../src/utils/navigation-guidance';
import type { RouteStep } from '../src/services/route.service';

describe('navigation-guidance', () => {
  const rider = { latitude: -34.6, longitude: -58.38 };
  const target = { latitude: -34.61, longitude: -58.39 };

  it('bearingDegrees calcula rumbo entre puntos', () => {
    const bearing = bearingDegrees(rider, target);
    expect(bearing).toBeGreaterThan(0);
    expect(bearing).toBeLessThan(360);
  });

  it('formatDistanceAhead formatea distancias legibles', () => {
    expect(formatDistanceAhead(20)).toBe('Ahora');
    expect(formatDistanceAhead(85)).toBe('90 m');
    expect(formatDistanceAhead(450)).toBe('450 m');
    expect(formatDistanceAhead(1500)).toBe('1.5 km');
  });

  it('shortManeuverLine traduce maniobras comunes', () => {
    expect(shortManeuverLine('arrive', undefined, 'Destino')).toBe('Llegás a Destino');
    expect(shortManeuverLine('turn', 'right', 'Corrientes')).toBe('Girá a la derecha por Corrientes');
    expect(shortManeuverLine('roundabout', 'right')).toMatch(/rotonda/);
    expect(shortManeuverLine(undefined, undefined, 'Av. Siempre Viva')).toMatch(/Continuá/);
  });

  it('pickActiveStepIndex elige paso según proximidad', () => {
    const steps: RouteStep[] = [
      { instruction: 'head north', distance: 100, duration: 10, location: rider },
      {
        instruction: 'turn',
        distance: 200,
        duration: 20,
        location: { latitude: -34.605, longitude: -58.385 },
      },
    ];
    expect(pickActiveStepIndex(steps, rider)).toBe(1);
    expect(pickActiveStepIndex(steps, null)).toBe(0);
  });

  it('metersToManeuver usa location o distance del paso', () => {
    const step: RouteStep = {
      instruction: 'turn',
      distance: 120,
      duration: 10,
      location: target,
    };
    expect(metersToManeuver(rider, step)).toBeGreaterThan(0);
    expect(metersToManeuver(rider, { instruction: 'x', distance: 50, duration: 1 })).toBe(50);
  });

  it('buildNavGuidance arma instrucción completa', () => {
    const steps: RouteStep[] = [
      { instruction: 'head', distance: 0, duration: 0, maneuverType: 'depart' },
      {
        instruction: 'turn right',
        distance: 200,
        duration: 30,
        maneuverType: 'turn',
        maneuverModifier: 'right',
        streetName: 'Callao',
        location: { latitude: -34.601, longitude: -58.381 },
      },
    ];
    const guidance = buildNavGuidance(steps, rider);
    expect(guidance).not.toBeNull();
    expect(guidance!.maneuverLine).toMatch(/derecha/);
    expect(guidance!.instruction.length).toBeGreaterThan(5);
  });

  it('bearingAlongPolyline y resolveNavHeading priorizan GPS y polyline', () => {
    const polyline = [
      rider,
      { latitude: -34.601, longitude: -58.381 },
      { latitude: -34.602, longitude: -58.382 },
    ];
    expect(bearingAlongPolyline(polyline, rider)).not.toBeNull();
    expect(bearingAlongPolyline([rider], rider)).toBeNull();
    expect(resolveNavHeading(rider, target, polyline, 90, 2)).toBe(90);
    expect(resolveNavHeading(rider, target, null, undefined, undefined)).toBeGreaterThan(0);
    expect(resolveNavHeading(rider, null, null)).toBe(0);
  });

  it('maneuverIconName mapea iconos por tipo/modificador', () => {
    expect(maneuverIconName('arrive')).toBe('flag-checkered');
    expect(maneuverIconName('turn', 'left')).toBe('arrow-left-top');
    expect(maneuverIconName('turn', 'right')).toBe('arrow-right-top');
    expect(maneuverIconName('fork')).toBe('arrow-right-top');
    expect(maneuverIconName('unknown')).toBe('navigation-variant');
  });
});
