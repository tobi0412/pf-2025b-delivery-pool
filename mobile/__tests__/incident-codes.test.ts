import { INCIDENT_CODES, incidentCodeLabel } from '../src/constants/incident-codes';

describe('incident-codes', () => {
  it('expone labels en español para todos los códigos', () => {
    expect(INCIDENT_CODES).toHaveLength(5);
    expect(incidentCodeLabel('CLIENT_ABSENT')).toBe('Cliente ausente');
    expect(incidentCodeLabel('WRONG_ADDRESS')).toBe('Dirección incorrecta');
    expect(incidentCodeLabel('MERCHANT_CLOSED')).toBe('Comercio cerrado');
    expect(incidentCodeLabel('ORDER_DAMAGED')).toBe('Pedido dañado');
    expect(incidentCodeLabel('RIDER_EMERGENCY')).toBe('Emergencia del rider');
  });

  it('conserva el código API cuando no hay label', () => {
    expect(incidentCodeLabel('UNKNOWN_CODE')).toBe('UNKNOWN_CODE');
  });
});
