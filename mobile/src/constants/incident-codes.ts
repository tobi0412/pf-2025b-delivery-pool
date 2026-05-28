/** Labels en español para códigos de incidencia (API mantiene el enum). */
export const INCIDENT_CODES = [
  { code: 'CLIENT_ABSENT', label: 'Cliente ausente' },
  { code: 'WRONG_ADDRESS', label: 'Dirección incorrecta' },
  { code: 'MERCHANT_CLOSED', label: 'Comercio cerrado' },
  { code: 'ORDER_DAMAGED', label: 'Pedido dañado' },
  { code: 'RIDER_EMERGENCY', label: 'Emergencia del rider' },
] as const;

export type IncidentCode = (typeof INCIDENT_CODES)[number]['code'];

export function incidentCodeLabel(code: string): string {
  return INCIDENT_CODES.find((item) => item.code === code)?.label ?? code;
}
