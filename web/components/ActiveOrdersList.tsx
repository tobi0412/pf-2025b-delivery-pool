"use client"

import {
  AlertCircle,
  Clock,
  CreditCard,
  MapPin,
  Phone,
  Truck,
  Loader2,
  XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  formatOrderCurrency,
  getStatusBadgeColor,
  getStatusLabel,
  type OrderStatus,
} from "@/lib/order-display"
import { isAddressCorrectionWindowOpen, type ActiveOrder } from "@/lib/active-order"
import WhatsAppContactButton from "@/components/WhatsAppContactButton"
import { OrderIncidentActions } from "@/components/OrderIncidentActions"
import { cn } from "@/lib/utils"

const SECTIONS: {
  id: string
  title: string
  statuses: OrderStatus[]
}[] = [
  { id: "pending", title: "Requiere atención", statuses: ["PENDING"] },
  { id: "ready", title: "Listos para asignar", statuses: ["READY"] },
  { id: "assigned", title: "Asignados", statuses: ["ASSIGNED"] },
  { id: "travel", title: "En camino", statuses: ["IN_TRAVEL"] },
  {
    id: "incidents",
    title: "Incidencias activas",
    statuses: ["AWAITING_ADDRESS_FIX", "AWAITING_MERCHANT_REMEDIATION", "AWAITING_MERCHANT_CLOSED_CONFIRM", "RETURNING"],
  },
]

function canCancelOrder(status: OrderStatus): boolean {
  return status === "PENDING" || status === "READY" || status === "ASSIGNED"
}

function getOrderCardStatusLabel(order: ActiveOrder): string {
  if (order.status === "AWAITING_ADDRESS_FIX" && !isAddressCorrectionWindowOpen(order)) {
    return "Corrección vencida"
  }
  return getStatusLabel(order.status)
}

function OrderMeta({
  icon: Icon,
  children,
}: {
  icon: typeof MapPin
  children: React.ReactNode
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
      <Icon className="h-3.5 w-3.5 shrink-0 opacity-70" />
      {children}
    </span>
  )
}

function OrderCard({
  order,
  showBusiness,
  markingReadyOrderId,
  onMarkReady,
  onCancelOrder,
  authFetch,
  onOrdersRefetch,
  onOpenAddressFix,
}: {
  order: ActiveOrder
  showBusiness: boolean
  markingReadyOrderId?: number | null
  onMarkReady: (id: number) => void
  onCancelOrder: (order: ActiveOrder) => void
  authFetch?: (path: string, init?: RequestInit) => Promise<Response>
  onOrdersRefetch?: () => void | Promise<void>
  onOpenAddressFix?: (order: ActiveOrder) => void
}) {
  const markingReady = markingReadyOrderId === order.id
  return (
    <article className="rounded-xl border border-border/60 bg-card p-4 shadow-sm transition-colors hover:border-primary/25 hover:shadow-md">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs tabular-nums text-muted-foreground">#{order.id}</span>
            <span
              className={cn(
                "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
                getStatusBadgeColor(order.status),
              )}
            >
              {getOrderCardStatusLabel(order)}
            </span>
          </div>

          <h3 className="text-sm font-bold leading-snug text-foreground">{order.description}</h3>

          {order.rider?.name &&
          (order.status === "ASSIGNED" || order.status === "IN_TRAVEL") ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-300">
                Repartidor: {order.rider.name}
              </p>
              <WhatsAppContactButton
                phone={order.rider.phone}
                label="WhatsApp"
                message={`Hola ${order.rider.name}, te escribo por el pedido #${order.id} en DeliveryPool.`}
              />
            </div>
          ) : null}

          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            <OrderMeta icon={MapPin}>{order.destination_address}</OrderMeta>
            {showBusiness ? <OrderMeta icon={Truck}>{order.business.name}</OrderMeta> : null}
            {order.client_phone ? <OrderMeta icon={Phone}>{order.client_phone}</OrderMeta> : null}
            {order.payment_method ? (
              <OrderMeta icon={CreditCard}>{order.payment_method}</OrderMeta>
            ) : null}
            {order.estimated_ready_time ? (
              <OrderMeta icon={Clock}>
                {new Date(order.estimated_ready_time).toLocaleString("es-AR", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </OrderMeta>
            ) : null}
          </div>

          {order.geocode_failed &&
          (order.status === "PENDING" || order.status === "READY") ? (
            <p className="flex items-start gap-1.5 rounded-md border border-amber-300/50 bg-amber-50/70 px-2.5 py-1.5 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-100">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              No pudimos ubicar la dirección en el mapa. La asignación puede demorar hasta que se
              confirme la ubicación.
            </p>
          ) : null}

          {order.notes ? (
            <p className="text-xs leading-relaxed text-muted-foreground">{order.notes}</p>
          ) : null}

          {authFetch && onOrdersRefetch ? (
            <OrderIncidentActions
              order={order}
              authFetch={authFetch}
              onUpdated={onOrdersRefetch}
              onCorrectAddress={onOpenAddressFix ? () => onOpenAddressFix(order) : undefined}
            />
          ) : null}
        </div>

        <div className="flex shrink-0 flex-row items-center gap-3 sm:flex-col sm:items-end">
          <p className="text-base font-bold tabular-nums text-primary">
            {formatOrderCurrency(order.amount)}
          </p>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            {order.status === "PENDING" ? (
              <Button
                type="button"
                size="sm"
                disabled={markingReady}
                onClick={() => onMarkReady(order.id)}
              >
                {markingReady ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Marcando…
                  </>
                ) : (
                  "Marcar listo"
                )}
              </Button>
            ) : null}
            {canCancelOrder(order.status) ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-destructive border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onCancelOrder(order)}
              >
                <XCircle className="mr-1 h-3.5 w-3.5" />
                Cancelar
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  )
}

type ActiveOrdersListProps = {
  orders: ActiveOrder[]
  showBusiness?: boolean
  markingReadyOrderId?: number | null
  onMarkReady: (orderId: number) => void
  onCancelOrder: (order: ActiveOrder) => void
  authFetch?: (path: string, init?: RequestInit) => Promise<Response>
  onOrdersRefetch?: () => void | Promise<void>
  onOpenAddressFix?: (order: ActiveOrder) => void
}

export function ActiveOrdersList({
  orders,
  showBusiness = false,
  markingReadyOrderId = null,
  onMarkReady,
  onCancelOrder,
  authFetch,
  onOrdersRefetch,
  onOpenAddressFix,
}: ActiveOrdersListProps) {
  const sections = SECTIONS.map((section) => ({
    ...section,
    items: orders.filter((o) => section.statuses.includes(o.status)),
  })).filter((s) => s.items.length > 0)

  return (
    <div className="space-y-6">
      {sections.map((section) => (
        <section key={section.id}>
          <div className="mb-3 flex items-center gap-2">
            {section.id === "pending" ? (
              <AlertCircle className="h-4 w-4 text-primary" />
            ) : (
              <Truck className="h-4 w-4 text-primary" />
            )}
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {section.title}
              <span className="ml-1.5 normal-case tabular-nums text-foreground">
                ({section.items.length})
              </span>
            </h3>
          </div>
          <div className="space-y-2.5">
            {section.items.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                showBusiness={showBusiness}
                markingReadyOrderId={markingReadyOrderId}
                onMarkReady={onMarkReady}
                onCancelOrder={onCancelOrder}
                authFetch={authFetch}
                onOrdersRefetch={onOrdersRefetch}
                onOpenAddressFix={onOpenAddressFix}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
