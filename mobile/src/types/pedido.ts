/** Estados tal como los devuelve la API (enum OrderStatus en backend). */
export type OrderStatusType =
  | 'PENDING'
  | 'READY'
  | 'ASSIGNED'
  | 'IN_TRAVEL'
  | 'DELIVERED'
  | 'CANCELLED';

export const OrderStatus = {
  PENDING: 'PENDING',
  READY: 'READY',
  ASSIGNED: 'ASSIGNED',
  IN_TRAVEL: 'IN_TRAVEL',
  DELIVERED: 'DELIVERED',
  CANCELLED: 'CANCELLED',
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
}

/**
 * Forma JSON de OrderDTO en la API (snake_case).
 */
export interface PedidoResponse {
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
}

export function pedidoAmount(p: PedidoResponse): number {
  const a = p.amount as unknown;
  if (typeof a === 'number') return a;
  return Number(a);
}
