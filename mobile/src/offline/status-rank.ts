import { OrderStatus, type OrderStatusType } from '../types/pedido';

const RANK: Record<OrderStatusType, number> = {
  PENDING: 0,
  READY: 1,
  ASSIGNED: 2,
  IN_TRAVEL: 3,
  AWAITING_ADDRESS_FIX: 3,
  AWAITING_MERCHANT_REMEDIATION: 3,
  AWAITING_MERCHANT_CLOSED_CONFIRM: 3,
  RETURNING: 3,
  DELIVERED: 4,
  CANCELLED: 5,
};

export function statusRank(status: OrderStatusType): number {
  return RANK[status] ?? 0;
}

export function maxStatus(a: OrderStatusType, b: OrderStatusType): OrderStatusType {
  return statusRank(a) >= statusRank(b) ? a : b;
}

export function isAllowedLocalTransition(
  from: OrderStatusType,
  to: OrderStatusType
): boolean {
  if (from === to) return true;
  if (from === OrderStatus.ASSIGNED && to === OrderStatus.IN_TRAVEL) return true;
  if (from === OrderStatus.IN_TRAVEL && to === OrderStatus.DELIVERED) return true;
  return false;
}

export function canReportIncident(status: OrderStatusType): boolean {
  return status === OrderStatus.ASSIGNED || status === OrderStatus.IN_TRAVEL;
}

export function isTerminalStatus(status: OrderStatusType): boolean {
  return status === OrderStatus.DELIVERED || status === OrderStatus.CANCELLED;
}
