/** VehicleType en backend. */
export type VehicleType = 'BIKE' | 'MOTORCYCLE' | 'CAR';

/**
 * Forma JSON de RiderDTO en la API (snake_case).
 * La API actual no incluye efectivo; los campos opcionales son solo para UI local.
 */
export interface RepartidorResponse {
  id: number;
  first_name: string;
  surname: string;
  email: string;
  phone: string;
  identification: string;
  type: VehicleType;
  license_plate: string;
  available: boolean;
  active: boolean;
  latitude: number | null;
  longitude: number | null;
  pool_id?: number | null;
  current_cash_amount?: number;
  cash_limit?: number;
  cash_settlement_blocked?: boolean;
  efectivoEnMano?: number;
  topeEfectivo?: number;
}

export function repartidorNombreCompleto(r: RepartidorResponse): string {
  return `${r.first_name} ${r.surname}`.trim();
}
