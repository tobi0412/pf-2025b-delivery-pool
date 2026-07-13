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
  incident_code?: string | null
  incident_label?: string | null
  incident_notes?: string | null
  return_required?: boolean | null
  return_confirmed_at?: string | null
  address_correction_deadline_at?: string | null
  merchant_remediation_deadline_at?: string | null
  merchant_closed_confirm_deadline_at?: string | null
  return_marked_at_merchant_at?: string | null
}

const ACTIVE: OrderStatus[] = [
  "PENDING",
  "READY",
  "ASSIGNED",
  "IN_TRAVEL",
  "RETURNING",
  "AWAITING_ADDRESS_FIX",
  "AWAITING_MERCHANT_REMEDIATION",
  "AWAITING_MERCHANT_CLOSED_CONFIRM",
]

/** Query para /api/orders/page — evita traer DELIVERED/CANCELLED del listado operativo. */
export const ACTIVE_ORDER_STATUSES_PARAM = ACTIVE.join(",")

export function isActiveOrderStatus(status: OrderStatus): boolean {
  return ACTIVE.includes(status)
}

export function parseActiveOrders(ordersData: unknown): ActiveOrder[] {
  if (!Array.isArray(ordersData)) return []
  return ordersData.filter((o: ActiveOrder) => isActiveOrderStatus(o.status))
}

export function parseActiveOrdersPage(pageData: unknown): ActiveOrder[] {
  if (!pageData || typeof pageData !== "object") return []
  const content = (pageData as { content?: unknown }).content
  return parseActiveOrders(content)
}

export function isAddressCorrectionWindowOpen(order: ActiveOrder, now = Date.now()): boolean {
  if (order.status !== "AWAITING_ADDRESS_FIX") return false
  if (!order.address_correction_deadline_at) return false
  const deadlineMs = new Date(order.address_correction_deadline_at).getTime()
  return Number.isFinite(deadlineMs) && now < deadlineMs
}

const STATUS_ORDER: Record<OrderStatus, number> = {
  PENDING: 0,
  READY: 1,
  ASSIGNED: 2,
  IN_TRAVEL: 3,
  AWAITING_ADDRESS_FIX: 4,
  AWAITING_MERCHANT_REMEDIATION: 4,
  AWAITING_MERCHANT_CLOSED_CONFIRM: 4,
  RETURNING: 5,
  DELIVERED: 6,
  CANCELLED: 7,
}

export function sortActiveOrders(orders: ActiveOrder[]): ActiveOrder[] {
  return [...orders].sort((a, b) => {
    const sa = STATUS_ORDER[a.status]
    const sb = STATUS_ORDER[b.status]
    if (sa !== sb) return sa - sb
    return new Date(b.creation_date).getTime() - new Date(a.creation_date).getTime()
  })
}
