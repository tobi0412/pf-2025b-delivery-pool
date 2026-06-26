"use client"

import { MapPin, Package, Phone, Store, Truck, AlertTriangle } from "lucide-react"
import {
  formatOrderCurrency,
  formatOrderDate,
  getStatusBadgeColor,
  getStatusLabel,
  type OrderStatus,
} from "@/lib/order-display"
import WhatsAppContactButton from "@/components/WhatsAppContactButton"
import { cn } from "@/lib/utils"

export type HistoryOrder = {
  id: number
  description: string
  destination_address: string
  status: OrderStatus
  business: { id: number; name: string }
  rider: { id: number; name: string; phone?: string | null } | null
  amount: number
  creation_date: string
  notes: string | null
  client_phone?: string
  payment_method?: string
  incident_code?: string | null
  incident_label?: string | null
  incident_notes?: string | null
}

const statusAccent: Partial<Record<OrderStatus, string>> = {
  DELIVERED: "border-l-emerald-500",
  CANCELLED: "border-l-red-400",
  IN_TRAVEL: "border-l-violet-500",
  ASSIGNED: "border-l-amber-500",
  READY: "border-l-blue-500",
  PENDING: "border-l-slate-400",
}

type Props = {
  order: HistoryOrder
  showBusiness: boolean
}

export function HistoryOrderCard({ order, showBusiness }: Props) {
  const accent = statusAccent[order.status] ?? "border-l-primary"

  return (
    <li
      className={cn(
        "border-l-4 bg-card/50 px-4 py-4 transition-colors hover:bg-muted/25 sm:px-6",
        accent,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Package className="h-3.5 w-3.5" />#{order.id}
            </span>
            <span
              className={cn(
                "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
                getStatusBadgeColor(order.status),
              )}
            >
              {getStatusLabel(order.status)}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatOrderDate(order.creation_date)}
            </span>
          </div>

          <p className="font-bold text-foreground">{order.description}</p>

          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary/80" />
            <span className="line-clamp-2">{order.destination_address}</span>
          </p>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {showBusiness ? (
              <span className="inline-flex items-center gap-1.5">
                <Store className="h-3.5 w-3.5" />
                {order.business.name}
              </span>
            ) : null}
            {order.rider ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <Truck className="h-3.5 w-3.5" />
                {order.rider.name}
                <WhatsAppContactButton
                  phone={order.rider.phone}
                  message={`Hola ${order.rider.name}, te escribo por el pedido #${order.id} en DeliveryPool.`}
                />
              </span>
            ) : null}
            {order.client_phone ? (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {order.client_phone}
              </span>
            ) : null}
          </div>

          {order.notes ? (
            <p className="rounded-md bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground line-clamp-2">
              {order.notes}
            </p>
          ) : null}

          {order.status === "CANCELLED" && (order.incident_label || order.incident_code) ? (
            <div className="rounded-md border border-red-200/80 bg-red-50/60 px-2.5 py-2 text-xs dark:border-red-500/30 dark:bg-red-950/20">
              <p className="flex items-center gap-1.5 font-semibold text-red-800 dark:text-red-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Cancelado por incidencia: {order.incident_label ?? order.incident_code}
              </p>
              {order.incident_notes ? (
                <p className="mt-1 text-red-700/90 dark:text-red-200/80">{order.incident_notes}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="shrink-0 text-right">
          <p className="text-xl font-bold text-primary">{formatOrderCurrency(order.amount)}</p>
          {order.payment_method ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{order.payment_method}</p>
          ) : null}
        </div>
      </div>
    </li>
  )
}
