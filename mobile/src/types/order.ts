/** Estados tal como los devuelve la API (enum OrderStatus en backend). */
export type OrderStatusType =
  | 'PENDING'
  | 'READY'
  | 'ASSIGNED'
  | 'IN_TRAVEL'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RETURNING'
  | 'AWAITING_ADDRESS_FIX'
  | 'AWAITING_MERCHANT_REMEDIATION'
  | 'AWAITING_MERCHANT_CLOSED_CONFIRM';

export const OrderStatus = {
  PENDING: 'PENDING',
  READY: 'READY',
  ASSIGNED: 'ASSIGNED',
  IN_TRAVEL: 'IN_TRAVEL',
  DELIVERED: 'DELIVERED',
  CANCELLED: 'CANCELLED',
  RETURNING: 'RETURNING',
  AWAITING_ADDRESS_FIX: 'AWAITING_ADDRESS_FIX',
  AWAITING_MERCHANT_REMEDIATION: 'AWAITING_MERCHANT_REMEDIATION',
  AWAITING_MERCHANT_CLOSED_CONFIRM: 'AWAITING_MERCHANT_CLOSED_CONFIRM',
} as const;

export interface BusinessInfo {
  id: number;
  name: string;
  address: string;
  phone?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

/** Rider embebido en OrderDTO (solo id y name). */
export interface OrderRiderInfo {
  id: number;
  name: string;
  phone?: string | null;
}

/**
 * Forma JSON de OrderDTO en la API (snake_case).
 */
export interface OrderResponse {
  id: number;
  description: string;
  destination_address: string;
  destination_latitude?: number | null;
  destination_longitude?: number | null;
  status: OrderStatusType;
  business: BusinessInfo;
  rider: OrderRiderInfo | null;
  amount: number;
  creation_date: string;
  notes: string | null;
  client_phone: string | null;
  estimated_ready_time: string | null;
  payment_method: string | null;
  return_required?: boolean | null;
  return_confirmed_at?: string | null;
  address_correction_deadline_at?: string | null;
  merchant_remediation_deadline_at?: string | null;
  merchant_closed_confirm_deadline_at?: string | null;
  return_marked_at_merchant_at?: string | null;
  incident_code?: string | null;
  incident_label?: string | null;
  incident_notes?: string | null;
}

export function orderAmount(p: OrderResponse): number {
  const a = p.amount as unknown;
  if (typeof a === 'number') return a;
  return Number(a);
}

export function isRiderActiveStatus(status: OrderStatusType): boolean {
  return (
    status === OrderStatus.ASSIGNED ||
    status === OrderStatus.IN_TRAVEL ||
    status === OrderStatus.RETURNING ||
    status === OrderStatus.AWAITING_ADDRESS_FIX ||
    status === OrderStatus.AWAITING_MERCHANT_REMEDIATION ||
    status === OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM
  );
}

export function isRiderWaitingOnMerchantStatus(status: OrderStatusType): boolean {
  return (
    status === OrderStatus.AWAITING_ADDRESS_FIX ||
    status === OrderStatus.AWAITING_MERCHANT_REMEDIATION ||
    status === OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM
  );
}

export function isRiderRouteOperationalStatus(status: OrderStatusType): boolean {
  return status === OrderStatus.ASSIGNED || status === OrderStatus.IN_TRAVEL;
}

/** @deprecated use OrderResponse */
export type PedidoResponse = OrderResponse;

/** @deprecated use orderAmount */
export const pedidoAmount = orderAmount;
