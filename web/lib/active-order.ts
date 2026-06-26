import type { OrderStatus } from "@/lib/order-display"

export type ActiveOrderBusiness = {
  id: number
  name: string
  address: string
  latitude?: number | null
  longitude?: number | null
  pool_id?: number | null
}

export type ActiveOrder = {
  id: number
  description: string
  destination_address: string
  destination_latitude?: number | null
  destination_longitude?: number | null
  status: OrderStatus
  business: ActiveOrderBusiness
  rider: { id: number; name: string; phone?: string | null } | null
  amount: number
  creation_date: string
  notes: string | null
  client_phone?: string
  estimated_ready_time?: string | null
  payment_method?: string
  geocode_failed?: boolean | null
}

const ACTIVE: OrderStatus[] = ["PENDING", "READY", "ASSIGNED", "IN_TRAVEL"]

export function isActiveOrderStatus(status: OrderStatus): boolean {
  return ACTIVE.includes(status)
}

const STATUS_ORDER: Record<OrderStatus, number> = {
  PENDING: 0,
  READY: 1,
  ASSIGNED: 2,
  IN_TRAVEL: 3,
  DELIVERED: 4,
  CANCELLED: 5,
}

export function sortActiveOrders(orders: ActiveOrder[]): ActiveOrder[] {
  return [...orders].sort((a, b) => {
    const sa = STATUS_ORDER[a.status]
    const sb = STATUS_ORDER[b.status]
    if (sa !== sb) return sa - sb
    return new Date(b.creation_date).getTime() - new Date(a.creation_date).getTime()
  })
}
