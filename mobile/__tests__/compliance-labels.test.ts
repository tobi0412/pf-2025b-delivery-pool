import { complianceEventLabel } from '../src/utils/compliance-labels';

describe('complianceEventLabel', () => {
  it('traduce SHIFT_NO_SHOW', () => {
    expect(complianceEventLabel('SHIFT_NO_SHOW')).toBe('No te presentaste al turno');
  });

  it('devuelve fallback legible para códigos desconocidos', () => {
    expect(complianceEventLabel('CUSTOM_CODE')).toBe('custom code');
  });
});
