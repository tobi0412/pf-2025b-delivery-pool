import { INCIDENT_CODES, incidentCodeLabel, incidentCodesForOrder } from '../src/constants/incident-codes';
import { OrderStatus } from '../src/types/pedido';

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

  it('oculta dirección incorrecta y pedido dañado antes de retirar el pedido', () => {
    const assignedCodes = incidentCodesForOrder(OrderStatus.ASSIGNED).map((item) => item.code);
    expect(assignedCodes).not.toContain('WRONG_ADDRESS');
    expect(assignedCodes).not.toContain('CLIENT_ABSENT');
    expect(assignedCodes).not.toContain('ORDER_DAMAGED');
    expect(assignedCodes).toContain('MERCHANT_CLOSED');

    const inTravelCodes = incidentCodesForOrder(OrderStatus.IN_TRAVEL).map((item) => item.code);
    expect(inTravelCodes).toContain('WRONG_ADDRESS');
    expect(inTravelCodes).toContain('ORDER_DAMAGED');
    expect(inTravelCodes).not.toContain('MERCHANT_CLOSED');
  });
});
