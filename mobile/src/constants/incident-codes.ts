import { OrderStatus, type OrderStatusType } from '../types/pedido';

/** Labels en español para códigos de incidencia (API mantiene el enum). */
export const INCIDENT_CODES = [
  { code: 'CLIENT_ABSENT', label: 'Cliente ausente' },
  { code: 'WRONG_ADDRESS', label: 'Dirección incorrecta' },
  { code: 'MERCHANT_CLOSED', label: 'Comercio cerrado' },
  { code: 'ORDER_DAMAGED', label: 'Pedido dañado' },
  { code: 'RIDER_EMERGENCY', label: 'Emergencia del rider' },
] as const;

export type IncidentCode = (typeof INCIDENT_CODES)[number]['code'];

export const CLIENT_ABSENT_MIN_WAIT_SECONDS = 180;

export function incidentCodeLabel(code: string): string {
  return INCIDENT_CODES.find((item) => item.code === code)?.label ?? code;
}

/** Estado local esperado al encolar una incidencia offline (alineado con IncidentResolutionPolicy). */
export function optimisticStatusForIncident(
  code: string,
  currentStatus: OrderStatusType,
): OrderStatusType {
  switch (code) {
    case 'CLIENT_ABSENT':
    case 'ORDER_DAMAGED':
      return OrderStatus.RETURNING;
    case 'WRONG_ADDRESS':
      return OrderStatus.AWAITING_ADDRESS_FIX;
    case 'MERCHANT_CLOSED':
      return OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM;
    case 'RIDER_EMERGENCY':
      return currentStatus === OrderStatus.IN_TRAVEL
        ? OrderStatus.RETURNING
        : currentStatus;
    default:
      return currentStatus;
  }
}

export function incidentCodesForOrder(status: OrderStatusType): typeof INCIDENT_CODES {
  if (status === OrderStatus.IN_TRAVEL) {
    return INCIDENT_CODES.filter((item) => item.code !== 'MERCHANT_CLOSED');
  }
  if (status === OrderStatus.ASSIGNED) {
    return INCIDENT_CODES.filter(
      (item) =>
        item.code !== 'CLIENT_ABSENT' &&
        item.code !== 'WRONG_ADDRESS' &&
        item.code !== 'ORDER_DAMAGED'
    );
  }
  return INCIDENT_CODES;
}

export function incidentReportSubtitle(code: string, status: OrderStatusType): string {
  switch (code) {
    case 'CLIENT_ABSENT':
      return 'Deberás devolver el pedido al comercio cuando puedas. El comercio confirmará la recepción.';
    case 'WRONG_ADDRESS':
      return 'El comercio tiene 5 minutos para corregir la dirección. Esperá la actualización en el mapa.';
    case 'MERCHANT_CLOSED':
      return 'El comercio recibirá una confirmación. Solo reportá esto si estás en la puerta del local.';
    case 'ORDER_DAMAGED':
      return 'Deberás devolver el pedido al comercio cuando puedas.';
    case 'RIDER_EMERGENCY':
      return status === OrderStatus.ASSIGNED
        ? 'Se reasignará otro repartidor de inmediato.'
        : 'Devolvé el pedido al comercio cuando puedas; luego se reencolará prioritario.';
    default:
      return 'Seguí las instrucciones según el motivo elegido.';
  }
}

export function returningPanelMessage(businessName: string): string {
  return `Devolvé el pedido al comercio ${businessName} cuando puedas (podés terminar tus otras entregas primero).`;
}

export function riderAwaitingMerchantPanelTitle(status: OrderStatusType): string {
  switch (status) {
    case OrderStatus.AWAITING_ADDRESS_FIX:
      return 'Esperando corrección de dirección';
    case OrderStatus.AWAITING_MERCHANT_REMEDIATION:
      return 'Esperando reemplazo del comercio';
    case OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM:
      return 'Esperando confirmación del comercio';
    default:
      return 'Esperando al comercio';
  }
}

export function riderAwaitingMerchantPanelBody(status: OrderStatusType, businessName: string): string {
  switch (status) {
    case OrderStatus.AWAITING_ADDRESS_FIX:
      return `${businessName} está corrigiendo la dirección. Cuando la actualice, el pedido vuelve a estar en camino automáticamente.`;
    case OrderStatus.AWAITING_MERCHANT_REMEDIATION:
      return `${businessName} está preparando el reemplazo. Seguí atento a la app.`;
    case OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM:
      return `${businessName} debe confirmar si el local está abierto o cerrado.`;
    default:
      return `Esperá a que ${businessName} responda antes de continuar.`;
  }
}
