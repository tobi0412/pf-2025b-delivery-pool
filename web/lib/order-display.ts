export type OrderStatus =
  | "PENDING"
  | "READY"
  | "ASSIGNED"
  | "IN_TRAVEL"
  | "DELIVERED"
  | "CANCELLED"

export function getStatusLabel(status: OrderStatus): string {
  switch (status) {
    case "PENDING":
      return "En preparación"
    case "READY":
      return "Listo"
    case "ASSIGNED":
      return "Asignado"
    case "IN_TRAVEL":
      return "En camino"
    case "DELIVERED":
      return "Entregado"
    case "CANCELLED":
      return "Cancelado"
  }
}

export function getStatusBadgeColor(status: OrderStatus): string {
  switch (status) {
    case "PENDING":
      return "bg-yellow-400/20 text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-300 border border-yellow-300/50"
    case "READY":
      return "bg-orange-400/20 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200 border border-orange-300/50"
    case "ASSIGNED":
      return "bg-blue-400/20 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 border border-blue-300/50"
    case "IN_TRAVEL":
      return "bg-green-400/20 text-green-700 dark:bg-green-500/20 dark:text-green-300 border border-green-300/50"
    case "DELIVERED":
      return "bg-emerald-400/20 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200 border border-emerald-300/50"
    case "CANCELLED":
      return "bg-red-400/20 text-red-700 dark:bg-red-500/20 dark:text-red-300 border border-red-300/50"
  }
}

export function formatOrderCurrency(amount: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
  }).format(amount)
}

export function formatOrderDate(iso: string): string {
  return new Date(iso).toLocaleString("es-AR", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  "PENDING",
  "READY",
  "ASSIGNED",
  "IN_TRAVEL",
]

export const ORDER_STATUSES: OrderStatus[] = [
  ...ACTIVE_ORDER_STATUSES,
  "DELIVERED",
  "CANCELLED",
]

export const HISTORY_ORDER_STATUSES: OrderStatus[] = ["DELIVERED", "CANCELLED"]

export function isHistoryOrder(status: OrderStatus): boolean {
  return status === "DELIVERED" || status === "CANCELLED"
}
