import { coordinatesFromStored } from '../src/utils/coordinates';

describe('coordinates', () => {
  it('devuelve coordenadas válidas', () => {
    expect(coordinatesFromStored(-34.6, -58.38)).toEqual({
      latitude: -34.6,
      longitude: -58.38,
    });
  });

  it('rechaza null, NaN y rangos inválidos', () => {
    expect(coordinatesFromStored(null, -58.38)).toBeNull();
    expect(coordinatesFromStored(-34.6, undefined)).toBeNull();
    expect(coordinatesFromStored(Number.NaN, -58.38)).toBeNull();
    expect(coordinatesFromStored(91, 0)).toBeNull();
    expect(coordinatesFromStored(0, 181)).toBeNull();
  });
});
