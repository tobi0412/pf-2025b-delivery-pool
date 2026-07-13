/** VehicleType en backend. */
export type VehicleType = 'BIKE' | 'MOTORCYCLE' | 'CAR';

/** Forma JSON de RiderDTO en la API (snake_case). */
export interface RiderResponse {
  id: number;
  first_name: string;
  surname: string;
  email: string;
  phone: string;
  identification: string;
  type: VehicleType;
  license_plate: string;
  on_shift?: boolean;
  active: boolean;
  latitude: number | null;
  longitude: number | null;
  pool_id?: number | null;
  current_cash_amount?: number | null;
  cash_limit?: number | null;
  cash_settlement_blocked?: boolean;
  settlement_required?: boolean;
  settlement_hint_message?: string | null;
  settlement_hint_business_name?: string | null;
  settlement_due_business_id?: number | null;
  settlement_due_business_name?: string | null;
  settlement_due_deadline_at?: string | null;
  payout_cbu?: string | null;
  payout_alias?: string | null;
  pool_join_blocked?: boolean;
  pool_join_blocked_reason?: string | null;
}

export function riderFullName(r: RiderResponse): string {
  return `${r.first_name} ${r.surname}`.trim();
}

export function riderCashAmount(r: RiderResponse | null | undefined): number {
  return Number(r?.current_cash_amount ?? 0);
}

export function riderCashLimit(r: RiderResponse | null | undefined): number {
  return Number(r?.cash_limit ?? 0);
}

/** @deprecated use RiderResponse */
export type RepartidorResponse = RiderResponse;
